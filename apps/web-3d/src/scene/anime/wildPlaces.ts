export const animalPlaces={cats:"窗台花猫",dogs:"沙滩柴犬",tiger:"松林寻虎",fox:"山谷红狐",pasture:"高山牧场",birds:"蓝鸟掠林"} as const;
export type AnimalPlace=keyof typeof animalPlaces;
export function isAnimal(id:string):id is AnimalPlace{return Object.hasOwn(animalPlaces,id)}


export const sill={x:-13.375,z:16.627,top:.768,width:1.953,depth:.384};
export interface FootTraffic {x:number;y:number;z:number;speed:number;yaw:number}
export const footTraffic=new Set<FootTraffic>();
