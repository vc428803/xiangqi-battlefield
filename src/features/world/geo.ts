export const grid = { west:120, east:122.05, north:25.36, south:21.85, cols:385, rows:641 }
export const relief = { exaggeration:4.5, metersPerUnit:10000, plain:230, forest:2100 }
const xScale=11.132*Math.cos(23.6*Math.PI/180)
export function project(lon:number,lat:number) {return {x:(lon-121)*xScale,z:(23.6-lat)*11.11}}
export function unproject(x:number,z:number) {return {longitude:x/xScale+121,latitude:23.6-z/11.11}}
export function heightAt(data:Int16Array,lon:number,lat:number) {
  const u=Math.max(0,Math.min(grid.cols-1,(lon-grid.west)/(grid.east-grid.west)*(grid.cols-1)))
  const v=Math.max(0,Math.min(grid.rows-1,(grid.north-lat)/(grid.north-grid.south)*(grid.rows-1)))
  const i=Math.floor(u),j=Math.floor(v),dx=u-i,dz=v-j
  const row=(y:number)=>data[y*grid.cols+i]!*(1-dx)+data[y*grid.cols+Math.min(i+1,grid.cols-1)]!*dx
  return row(j)*(1-dz)+row(Math.min(j+1,grid.rows-1))*dz
}
export const visualHeight=(meters:number)=>Math.max(-.3,meters*relief.exaggeration/relief.metersPerUnit)
export function anchor(data:Int16Array,longitude:number,latitude:number):[number,number,number] {
  const {x,z}=project(longitude,latitude)
  return [x,visualHeight(heightAt(data,longitude,latitude)),z]
}
export const limits={wide:27,region:12}
export const regions=[
  ['雪山山脈',121.14,24.52],['中央山脈',121.25,24.02],['玉山山脈',120.97,23.52],
  ['阿里山山脈',120.73,23.39],['海岸山脈',121.39,23.19],['大屯火山群',121.53,25.17],
  ['西部平原',120.44,23.77],['花東縱谷',121.27,23.27],
] as const
