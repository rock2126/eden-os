"""Extract smoothed cyclic gait controls from CMU ASF/AMC motion samples."""
from pathlib import Path
from collections import defaultdict
import numpy as np
from scipy.spatial.transform import Rotation
import json
import sys

def xyz(angles):
    return Rotation.from_euler("xyz",angles,degrees=True).as_matrix()

def read_motion(source,name):
    text=(source / (name.split('_')[0]+".asf")).read_text()
    units=.0254/float(text.split(":units")[1].split("length")[1].split()[0])
    data,tree=text.split(':bonedata')[1].split(':hierarchy')
    bind={}
    for row in data.split('begin')[1:]:
        fields={k:v for k,*v in [line.split() for line in row.strip().splitlines() if line.strip()]}
        direction=np.array(fields['direction'],float)*float(fields['length'][0])*units
        frame=xyz(np.array(fields['axis'][:3],float))
        channels=['xyz'.index(d[1]) for d in fields.get('dof',[])]
        bind[fields['name'][0]]=(direction,frame,channels)
    samples=defaultdict(list)
    for line in (source / (name+".amc")).read_text().splitlines():
        if line and line[0].isalpha():
            key,*v=line.split()
            samples[key].append(list(map(float,v)))
    root=np.array(samples["root"])
    # Ignore an incomplete last frame rather than inventing data for missing joints.
    n=min(map(len,samples.values()))
    root=root[:n]
    dx,_,dz=root[-1,:3]-root[0,:3]
    front=Rotation.from_rotvec([0,-np.arctan2(dx,dz),0]).as_matrix()
    pos={'root':root[:,:3]@front.T*units}
    rot={'root':front@xyz(root[:,3:])}
    for line in tree.split('begin')[1].split('end')[0].strip().splitlines():
        parent,*children=line.split()
        for child in children:
            direction,frame,channels=bind[child]
            curves=np.zeros((n,3))
            if channels:
                curves[:,channels]=samples[child][:n]
            rot[child]=rot[parent] @ frame @ xyz(curves) @ frame.T
            pos[child]=pos[parent]+rot[child]@direction
    return n,pos,rot

def features(source,name):
    n,p,r=read_motion(source,name)
    result={'root':p['root'],'hip':.5*(p['lhipjoint']+p['rhipjoint']),'top':p['head']}
    def normalize(v):
        return v/np.linalg.norm(v,axis=-1,keepdims=True)
    for key,pair in [('pelvis','hipjoint'),('chest','clavicle')]:
        line=normalize(p['l'+pair]-p['r'+pair])
        result[key]=np.stack([-np.arctan2(line[:,2],line[:,0]),np.arcsin(line[:,1])],axis=1)
    spine=normalize((p['lclavicle']+p['rclavicle'])*.5-result['hip'])
    result['spine']=np.stack([np.arcsin(spine[:,2]),-np.arcsin(spine[:,0])],axis=1)
    result['head']=Rotation.from_matrix(r['head']).as_euler('xyz')
    for s in ['l','r']:
        result[s+'knee']=np.arccos(np.clip((normalize(p[s+'femur']-p[s+'hipjoint'])*normalize(p[s+'tibia']-p[s+'femur'])).sum(axis=1),-1,1))
        result[s+'ankle']=p[s+'tibia']
        fore=normalize(p[s+'foot']-p[s+'tibia'])
        result[s+'pitch']=np.arcsin(-fore[:,1])
        for label,start,end in [('arm','clavicle','humerus'),('forearm','humerus','radius')]:
            line=normalize(p[s+end]-p[s+start])
            result[s+label]=np.stack([np.arctan2(line[:,2],-line[:,1]),np.arcsin(line[:,0])],axis=1)
    return n,result

# CMU 120 Hz trials. Start frame at heel contact, duration of one
# stride in frames, and the interval of steady motion to use for the fit.
TRIALS = {
    "slow": ("07_05", 25, 187, 13, 471),
    "walk": ("07_01", 56, 130, 14, 296),
    "easy": ("16_47", 127, 134, 23, 397),
    "brisk": ("07_12", 25, 106, 5, 234),
    "run": ("16_45", 55, 84, 4, 131),
}
SIZE=48

def curve(phase, values, harmonics=5, centred=False, symmetry=0):
    """Least-squares periodic splines in a Fourier basis remove sensor jitter."""
    def basis(t):
        cols=[] if centred else [np.ones_like(t)]
        for h in range(1,harmonics+1):
            if symmetry and (-1)**h != symmetry:
                continue
            cols.extend([np.sin(2*np.pi*h*t),np.cos(2*np.pi*h*t)])
        return np.stack(cols,axis=1)
    fit=np.linalg.lstsq(basis(phase),values,rcond=None)[0]
    return basis(np.arange(SIZE)/SIZE)@fit

def sample(source,trial):
    name,start,period,lo,hi=trial
    n,f=features(source,name)
    if n<hi:
        raise ValueError("Incomplete trial "+name)
    indices=np.arange(lo,hi)
    t=(indices-start)/period
    # Average the left and mirrored right sides. The two limbs then sample
    # the same control curve with exactly half a cycle of phase separation.
    phase=np.concatenate([t,t+.5])
    def pair(key,axis=None,mirror=False):
        a,b=(f[side+key][indices] for side in ('l','r'))
        if axis is not None:
            a,b=a[:,axis],b[:,axis]
        return np.concatenate([a,-b if mirror else b])
    def body(key,axis,symmetric=False):
        values=f[key][indices,axis]
        if key=='hip':
            values=values-np.polyval(np.polyfit(t,values,1),t)
        return curve(t,values,4,True,1 if symmetric else -1)
    def limb(key,axis=None,mirror=False):
        return curve(phase,pair(key,axis,mirror),6)
    hip=f['hip'][indices]
    pitch=limb('pitch')
    running=name=='16_45'
    flat=slice(1,5) if running else slice(6,16)
    pitch-=pitch[flat].mean()
    ankle_y=limb('ankle',1)
    ankle_y-=ankle_y.min()
    stride=np.polyfit(t,hip[:,2],1)[0]
    ankle_z=curve(phase,pair('ankle',2)-np.tile(hip[:,2],2),7)/stride
    foot_side=curve(phase,pair('ankle',0,True)-np.concatenate([hip[:,0],-hip[:,0]]),4,True)
    # Metres, radians and normalized forward swing. The runtime handles
    # exact planted contacts using each fitted leg and shoe, in world space.
    controls=np.stack([
        body('hip',0),body('hip',1,True),body('hip',2,True),
        body('pelvis',0),body('pelvis',1),body('chest',0),body('chest',1),
        body('spine',0,True),body('spine',1),body('head',0,True),body('head',1),
        limb('arm',0),limb('arm',1,True),limb('forearm',0),limb('forearm',1,True),
        pitch,ankle_y,ankle_z,foot_side,limb('knee')
    ],axis=1)
    return np.rint(controls*10000).astype(int).tolist()

if __name__=="__main__":
    source=Path(sys.argv[1])
    target=Path(__file__).resolve().parents[1]/"src/scene/locomotion.json"
    chunks=[]
    for label,info in TRIALS.items():
        rows=sample(source,info)
        chunks.append('  "' +label+'": [\n    '+',\n    '.join(json.dumps(r,separators=(',',':')) for r in rows)+'\n  ]')
    target.write_text('{\n'+',\n'.join(chunks)+'\n}\n')
