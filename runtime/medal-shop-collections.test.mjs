import {test} from "node:test";
import assert from "node:assert/strict";
import {MEDAL_SHOP_COLLECTIONS,MASTERY_SHOP_COLLECTIONS,COLLECTION_SHOP_PRICES,medalShopCollection} from "./medal-shop-collections.mjs";

test("the shop has four coherent genre families with four pure-cosmetic unlocks each",()=>{
  assert.equal(MEDAL_SHOP_COLLECTIONS.length,4);
  assert.deepEqual(MEDAL_SHOP_COLLECTIONS.map(set=>set.tier),["easy","normal","hard","expert"]);
  assert.equal(new Set(MEDAL_SHOP_COLLECTIONS.map(set=>set.genre)).size,4);
  assert.equal(Object.keys(COLLECTION_SHOP_PRICES).length,52);
  for(const set of MEDAL_SHOP_COLLECTIONS){
    assert.equal(medalShopCollection(set.id),set);
    for(const role of ["background","highway","hud","notes"]){
      const [price,difficulty]=COLLECTION_SHOP_PRICES[set.id+"-"+role];
      assert.ok(price>=20&&price<=45);
      assert.equal(difficulty,set.tier);
    }
    assert.equal(Object.hasOwn(set.costs,"power"),false);
  }
  assert.equal(medalShopCollection("../foo"),null);
});

test("each of the nine companions has four cosmetic purchases without a difficulty gate",()=>{
  assert.equal(new Set(MASTERY_SHOP_COLLECTIONS.map(set=>set.dogId)).size,9);
  for(const set of MASTERY_SHOP_COLLECTIONS){
    assert.equal(set.tier,null);
    assert.deepEqual(Object.keys(set.costs),["background","highway","hud","notes"]);
    assert.ok(Object.entries(set.costs).every(([role,cost])=>COLLECTION_SHOP_PRICES[set.id+"-"+role][0]===cost));
  }
});
