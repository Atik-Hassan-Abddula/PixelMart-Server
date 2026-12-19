import test from "node:test";
import assert from "node:assert/strict";
import { calculateSellerMoney, PLATFORM_COMMISSION_RATE, SELLER_EARNING_RATE } from "./dashboard.service.js";

test("seller commission rates match dashboard authoritative values", () => {
  assert.equal(PLATFORM_COMMISSION_RATE, 0.1);
  assert.equal(SELLER_EARNING_RATE, 0.9);
});

test("calculateSellerMoney computes gross/commission/net", () => {
  const money = calculateSellerMoney(100);
  assert.deepEqual(money, { grossSales: 100, platformCommission: 10, netEarnings: 90 });
});

test("calculateSellerMoney rounds to 2 decimals", () => {
  const money = calculateSellerMoney(33.33);
  assert.equal(money.grossSales, 33.33);
  assert.equal(money.platformCommission, 3.33);
  assert.equal(money.netEarnings, 30);
});

test("calculateSellerMoney handles non-finite input safely", () => {
  const money = calculateSellerMoney(Number.NaN);
  assert.deepEqual(money, { grossSales: 0, platformCommission: 0, netEarnings: 0 });
});
