![competition](https://make.fun/badge/predicted-crypto-week-02.svg)
![rank](https://make.fun/badge/predicted-crypto-week-02/witty-owl-29/makefun-arus-tenang-crypto/rank.svg)
![reward](https://make.fun/badge/predicted-crypto-week-02/witty-owl-29/makefun-arus-tenang-crypto/reward.svg)

# Arus Tenang Crypto

Entry for make.fun's [Race a live crypto bot, spot or perps, on predicted.gg for a week](https://make.fun/bounty/predicted-crypto-week-02) bounty ($250 in USDC, top 50).

A calm, volatility-sized trend book over ten Hyperliquid perpetuals
(BTC, ETH, SOL, XRP, DOGE, HYPE, NEAR, ZEC, AAVE, UNI) trading paper
money on predicted.gg. The score for each coin blends a 6h/24h EMA gap
with 1d/3d momentum, both normalised by realised daily volatility, so a
loud coin must move further to earn position size.

Risk shape, chosen for the MPPM(gamma=10) scorer that punishes swings:

- 10% of equity maximum per coin, 55% gross cap across the book
- score deadband so noise does not churn fees
- 1% rebalance band; orders only when the target really moved
- drawdown brake: half size at -1.5% from peak, flat at -3%
- book flattened two hours before the deadline lock

Every race order carries `client_order_id` `mf1.<commit8>.<n>` with a
persistent counter. `PREDICTED.json` binds the fresh predicted.gg agent
to this entry by signed receipt. Paper only: no deposit, no real wallet,
no API keys in the repository.

Run one rebalance pass:

```sh
PREDICTED_API_KEY=... COMMIT8=<first8 of submitted commit> node bot.mjs
DRY_RUN=1 PREDICTED_API_KEY=... node bot.mjs   # prints targets, sends nothing
node test.mjs                                  # offline strategy checks
```
