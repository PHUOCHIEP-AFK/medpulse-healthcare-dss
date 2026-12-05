import assert from "node:assert/strict";
import {periodBounds,shiftPeriod,overviewSummary} from "../lib/overview.ts";
assert.deepEqual(periodBounds("week","2026-01-01"),{start:"2025-12-29",end:"2026-01-04",days:7});
assert.equal(periodBounds("week","2026-01-04").start,"2025-12-29");
assert.equal(periodBounds("month","2024-02-12").days,29);
assert.equal(periodBounds("year","2024-11-18").days,366);
assert.equal(shiftPeriod("month","2026-01-31",1),"2026-02-01");
assert.equal(shiftPeriod("year","2024-02-29",1),"2025-01-01");
assert.throws(()=>periodBounds("day","2026-02-30"));
const state={departments:[{id:1,name:"A"}],arrivals:[
  {id:1,departmentId:1,date:"2026-11-18",shift:"Sáng",count:20,isActual:true},
  {id:2,departmentId:1,date:"2026-11-18",shift:"Chiều",count:15,isActual:true},
  {id:3,departmentId:1,date:"2026-11-19",shift:"Sáng",count:8,isActual:true},
  {id:4,departmentId:1,date:"2026-11-18",shift:"Đêm",count:999,isDemo:true},
  {id:5,departmentId:1,date:"2025-11-18",shift:"Sáng",count:50,isActual:true},
]};
const day=overviewSummary(state,"day","2026-11-18");
assert.equal(day.total,35);assert.equal(day.byShift[0].count,20);assert.equal(day.series[2].count,null);
const week=overviewSummary(state,"week","2026-11-18");
assert.equal(week.total,43);assert.equal(week.coveredDays,2);assert.equal(week.series.length,7);
assert.equal(overviewSummary(state,"month","2026-11-01").total,43);
const year=overviewSummary(state,"year","2026-01-01");
assert.equal(year.total,43);assert.equal(year.series.length,12);assert.equal(year.series[10].count,43);
assert.equal(year.departments[0].count,year.total);
assert.equal(overviewSummary(state,"day","2026-12-01").total,0);
console.log("PASS overview: calendar boundaries, leap year, navigation, actual-only totals, shift/month grouping, missing data");
