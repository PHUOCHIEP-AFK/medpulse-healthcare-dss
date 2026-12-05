import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { actualState, analytics, forecast, staffPlan, localToday, reorderQty, decisions } from "../lib/dss.ts";

const department={id:1,name:"Demo",shortName:"D",color:"#000",beds:20,occupied:10,doctors:3,nurses:5,avgStayDays:5,admissionRate:20};
const state={seeded:true,departments:[department],arrivals:[],supplies:[],shifts:[],equipment:[],orders:[],activities:[]};
assert.equal(staffPlan(state,localToday(1)).length,3);
const withDemand={...state,arrivals:[{departmentId:1,date:localToday(),count:100}]};
assert.equal(analytics(state).staffGap,0,"No forecast demand must not create artificial staffing requirements");
assert(analytics(withDemand).staffGap>0,"Unassigned shifts must contribute to shortages when demand exists");
assert(decisions(withDemand).some(d=>d.section==="staff"));
assert.equal(forecast({...state,arrivals:[{departmentId:1,date:"2000-01-01",count:999}]},1),0,"Old data must not forecast tomorrow");
assert(forecast({...state,arrivals:[{departmentId:1,date:localToday(),count:100}]},1)>0);
assert.equal(reorderQty({stock:10,minStock:20,dailyUse:4,leadDays:5}),30);
const reception={departmentId:1,date:localToday(),shift:"Sáng"};
const mixed={...state,arrivals:[{...reception,id:1,count:20,isActual:true},{...reception,id:2,count:15,isActual:true},{...reception,id:3,count:999,isDemo:true},{...reception,id:4,count:888},{...reception,id:5,count:111,isActual:true,isDemo:true}]};
assert.equal(analytics(actualState(mixed)).arrivalsToday,35,"Only explicitly actual reception may contribute; exclude demo and unknown legacy rows");
assert.equal(mixed.arrivals.length,5,"Filtering must preserve stored source data");
console.log("PASS DSS: missing shifts, stale history, forecast, reorder quantity");

// Run the API handlers with a database test double. Never writes a real database.
let handler,commits=0,rollbacks=0,writes=[];
class Request{
  constructor(){this.params={}}
  input(key,_type,value){this.params[key]=value;return this}
  async query(query){
    if(query.includes("FROM dbo.purchase_orders WITH"))return {recordset:[{id:1,supplyId:1,quantity:5,status:this.params.id===2?"Đang xử lý":"Chờ duyệt"}]};
    if(query.startsWith("UPDATE")||query.startsWith("DELETE"))writes.push({query,params:this.params});
    return {recordset:[],rowsAffected:[1]};
  }
}
class Transaction{async begin(){} async commit(){commits++} async rollback(){rollbacks++}}
const sql={connect:async()=>({request:()=>new Request()}),Request,Transaction,ISOLATION_LEVEL:{READ_COMMITTED:1},Int:1,Date:2,NVarChar:()=>3,Decimal:()=>4,VarChar:()=>5,close:async()=>{}};
const app={disable(){},use(){},get(){},post(_path,...handlers){handler=handlers.at(-1)},listen(){}};
const express=()=>app;express.json=()=>()=>{};
const require=createRequire(new URL("../sql-server-api/server.cjs",import.meta.url));
vm.runInNewContext(readFileSync(new URL("../sql-server-api/server.cjs",import.meta.url),"utf8"),{
  require:name=>name==="express"?express:name==="mssql"?sql:
    name==="./config.cjs"?{server:"test",database:"test"}:
    name==="./auth.cjs"?{installAuth:()=>({requireUser(){},initialize(){}})}:require(name),
  process:{env:{},on(){}},console:{log(){},error(){}},Date,Number,Promise,
});
const post=async (body,role="executive")=>{let status=200,result;await handler({body,user:{role,username:"test"}},{status(code){status=code;return this},json(value){result=value;return this}});return {status,result}};
assert.equal((await post({type:"transfer",from:1,to:2,quantity:3})).status,403);
assert.equal((await post({type:"shift",id:1,doctors:3,nurses:5},"equipment")).status,403);
assert.equal((await post({type:"department-policy",id:1,admissionRate:101,avgStayDays:5})).status,400);
assert.equal((await post({type:"supply-policy",id:1,minStock:2,dailyUse:-1,leadDays:3},"pharmacy")).status,400);
assert.equal((await post({type:"maintenance",id:1,date:"2026-02-30"},"equipment")).status,400);
assert.equal((await post({type:"decision",detail:"Reviewed DSS plan"})).status,200);
assert.equal((await post({type:"department-policy",id:1,admissionRate:30,avgStayDays:4.5})).status,200);
assert.equal((await post({type:"supply-policy",id:1,minStock:20,dailyUse:2.5,leadDays:3},"pharmacy")).status,200);
assert.equal((await post({type:"maintenance",id:1,date:"2026-12-01"},"equipment")).status,200);
assert.equal((await post({type:"approve",id:1,status:"Đang xử lý"},"pharmacy")).status,403);
assert.equal((await post({type:"receive",id:1},"pharmacy")).status,409);
assert.equal((await post({type:"approve",id:1,status:"Đang xử lý"})).status,200);
assert.equal((await post({type:"receive",id:2},"pharmacy")).status,200);
assert.equal(writes.at(-2).params.quantity,5);
assert.equal((await post({type:"demo-arrivals",date:"2026-11-18"})).status,403);
assert.equal(commits,6);assert.equal(rollbacks,4);
console.log("PASS API: role permissions, procurement transitions, invalid policies/date, decision audit, rollback");
