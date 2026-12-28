// Indexed by Monday = 0 in the stored timetable, recurring habits and
// attendance. Only the display columns change, never the stored weekday.
export type WeekStart="monday"|"sunday";
export const weekOrders={
  monday:[0,1,2,3,4,5,6],
  sunday:[6,0,1,2,3,4,5],
} as const;
export const weekOrigin=(raw:unknown):WeekStart=>raw==="sunday"?"sunday":"monday";
export const weekColumn=(index:number,start:WeekStart="monday")=>(index+(start==="sunday"?1:0))%7;
