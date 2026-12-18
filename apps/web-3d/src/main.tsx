import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { App } from "./App";

class WorldBoundary extends Component<{ children:ReactNode },{ error:Error|null }> {
  state:{error:Error|null}={error:null};
  static getDerivedStateFromError(error:Error){return {error};}
  render(){
    const error=this.state.error;
    if(!error)return this.props.children;
    const webgl=/WebGL|graphics context/i.test(error.message);
    return <main className="scene-unavailable" role="alert">
      <span>EDEN OS</span>
      <h1>{webgl?"暂时无法启动 3D 渲染":"伊甸城加载中断"}</h1>
      <p>{webgl?"需要支持 WebGL 2 的浏览器。请打开浏览器的图形加速并重新启动，或换用支持 WebGL 2 的设备。":"城市资源未能完整加载，请检查网络连接后重新载入。"}</p>
      <button className="btn-primary" onClick={()=>window.location.reload()}>重新载入</button>
    </main>;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode><WorldBoundary><App /></WorldBoundary></StrictMode>
);
