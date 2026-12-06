import test from "node:test";
import assert from "node:assert/strict";
import { examples, result, frame } from "../web/replay-model.mjs";

const trip={arrive:962,target:973}, times=[966,973,991,1006];
test("the target stays fixed even when the rider can board earlier",()=>{
  assert.equal(result(trip,times,0,3).next,966);
  const tie=result(trip,times,6,5);
  assert.equal(tie.margin,0);
  assert.equal(tie.next,973);
  assert.equal(frame(trip,tie,1).aboard,true);
  const miss=result(trip,times,7,5);
  assert.equal(miss.margin,-1);
  assert.equal(miss.next,991);
  assert.equal(frame(trip,miss,1).aboard,false);
  assert.equal(result(trip,[973],7,5).next,undefined);
});
test("scrubbing separates bus arrival, walk, departure and boarding",()=>{
  const r=result(trip,times,5,5);
  const at=t=>frame(trip,r,(t-r.start)/(r.end-r.start));
  assert.equal(at(961).walking,0);
  assert.equal(at(969).walking,.4);
  assert.equal(at(972).aboard,true);
  assert.equal(at(973).leaving,0);
  assert.equal(at(974).leaving,.5);
  assert.equal(at(975).leaving,1);
});
test("examples use a dated weekday, permitted direction and a reachable five-minute target",()=>{
  const data={labels:[["Carvolth","555","To Carvolth","Bay 1 Unloading Only","in"],["Carvolth","501","501 Langley Centre","Bay 3","out"]],
    calendar:{"2026-12-06":["a"],"2026-12-07":["a"]},events:{a:{0:[900,962,1080],1:times}}};
  const [route]=examples(data,"2026-12-06");
  assert.equal(route.day,"2026-12-07");
  assert.deepEqual(route.trips,[trip]);
  assert.equal(route.fromBay,"Bay 1");
  assert.equal(examples(data,"2027-01-03")[0].day,"2026-12-07");
  assert.deepEqual(examples({...data,labels:[]},"2026-12-06"),[]);
});
