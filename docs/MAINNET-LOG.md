# Mainnet log

Written by `scripts/live-mainnet-jobs.sh` on `gnoland-1`. Realm `gno.land/r/g1n8f297w44ej6n60g39kvrqzt6xmxz6a60ut97j/tamias/v5`.

| Time (UTC) | Step | Result | Block | Tx hash |
|---|---|---|---|---|
| 2026-12-17 09:15 | Owner sends 8 GNOT to the agent key for fees and storage | ok | 2344814 | `QelYSu1RZlJ8eBbT2239XDAt98Z33dYHzGKhaIxq1i0=` |
| 2026-12-17 09:15 | Owner sends 1.5 GNOT to the helper key for fees and storage | ok | 2344816 | `BMVPbhfjfMADRBrQgw1Od2TqbqG1/vOBzJ82BCoSKZ8=` |
| 2026-12-17 09:15 | Open job "Tavern restock" | ok | 2344818 | `QcPNRp9aGaHzPPb72Km5RyJDTTe4LMDgMnkIWmq4wf0=` |
| 2026-12-17 09:15 | Job 1: fund with 1 GNOT | ok | 2344820 | `N7QbOJjlCafsrUi/Nq1+jeuRM/VN/sV6wtA35tsEDRs=` |
| 2026-12-17 09:15 | Job 1: add the agent (limit 0.8 GNOT) | ok | 2344822 | `FrIBNXsNOWu+ic1SDd4AFjAPRRpGhrs6mKMsWxUz97Q=` |
| 2026-12-17 09:16 | Job 1: allow-list the shop | ok | 2344824 | `o2HqHgwlWPdR5HcCOjSXauogKh/+kj1bO2mY519I0kE=` |
| 2026-12-17 09:16 | Job 1: the agent buys a joke for 0.1 | PAID | 2344826 | `5zr1H53LpinvAGB6C7s/Ck3M+a2IFuMyA7chn1W8sw4=` |
| 2026-12-17 09:16 | Job 1: the same op id is sent again (nothing moves) | PAID | 2344828 | `CxerTYYpJfX4x9Kjv4x2J+uaGHYKHhCedoQDi1qrmkg=` |
| 2026-12-17 09:16 | Job 1: the agent buys a rumour for 0.2 | PAID | 2344830 | `LjB+soUD+udeuTv0Xk+o6ZDVdxLODdeccWNeoLmNRn0=` |
| 2026-12-17 09:16 | Job 1: close, and the unspent 0.7 GNOT comes back | ok | 2344831 | `kmT3saIxtE5+w/8o0Vo9BWmU/XK9PYUwTJrBvlUVxLI=` |
| 2026-12-17 09:16 | Open job "Research sprint" | ok | 2344833 | `BukO6S9f/UQDpkPjyjune+oW7vBJFtF2hGx7a8+iCE8=` |
| 2026-12-17 09:16 | Job 2: fund with 1 GNOT | ok | 2344835 | `rbefBMV7AYhUWM7UJ5+1FNbJdH+3GKuz33Bwrp1glbw=` |
| 2026-12-17 09:17 | Job 2: add the agent (limit 0.5 GNOT) | ok | 2344837 | `xH1NBHSY0cSTNvDa0C4f0dUFYU8IgFmA0BxY3MoXqNk=` |
| 2026-12-17 09:17 | Job 2: allow-list the shop | ok | 2344839 | `q1sGur78nDEeX+hbzLbUnVBjXgz6ucnf4CjXaKg/hOA=` |
| 2026-12-17 09:17 | Job 2: the agent hands a helper 0.1 of its own limit | ok | 2344841 | `gIe/eDBNk6PF26jm5pRTv/QL5UhoYk6hI7hD1294MIo=` |
| 2026-12-17 09:17 | Job 2: the helper asks for 0.2, over its limit | DENIED AGENT_LIMIT_EXCEEDED | 2344843 | `qzOJFSpsxLe6+et5BlflKuZoMtLeyr5ewVwE4GQ8vfs=` |
| 2026-12-17 09:17 | Job 2: the agent asks for 0.4, over the per-payment cap | DENIED PER_TX_CAP_EXCEEDED | 2344844 | `SgZxW77G02OiivkmGaJwweGIF94/sbzl+9VhiwkJZxU=` |
| 2026-12-17 09:17 | Job 2: the agent pays an address that is not allow-listed | DENIED PAYEE_NOT_ALLOWED | 2344846 | `h6HsjJsCG+lWrNiba3o8Xl1gR8nq7ARfvuVvwSp6Af8=` |
| 2026-12-17 09:17 | Job 2: the owner pauses the job | ok | 2344848 | `WXbI+UkPxC5Yg7iIiYqw0BX15m3S24A1dnKVSY8pbpA=` |
| 2026-12-17 09:17 | Job 2: the agent asks while the job is paused | DENIED JOB_NOT_ACTIVE | 2344850 | `WYzWHWZVQ0XpNMmgk711W/h0nALf9i9xNBIdXboeHW0=` |
| 2026-12-17 09:17 | Job 2: close, and the unspent 1 GNOT comes back | ok | 2344852 | `/dXwMxzKTK0eSqjuzHsD+wthpkRB5FIIH11FhtbH0eQ=` |
| 2026-12-17 09:18 | Open job "Market watch" | ok | 2344854 | `spjqq9lE658PHSM6NUw+paNlN99XTzO0X430LaAsByY=` |
| 2026-12-17 09:18 | Job 3: fund with 1 GNOT | ok | 2344855 | `r8aIBBXFht3ylSZP4dGjhe2N/L99JnFJOG46M6KmV/U=` |
| 2026-12-17 09:18 | Job 3: add the agent (limit 1.5 GNOT) | ok | 2344857 | `hutWHpWnSjwKdRAujI4diP7IP5uBDveiXtmtV41cXGU=` |
| 2026-12-17 09:18 | Job 3: allow-list the shop | ok | 2344859 | `asSpfyoL8gtDFFPReuTkKoZD7fIXZps/+mWZ1jQ++hs=` |
| 2026-12-17 09:18 | Job 3: held payments wait up to 30 days | ok | 2344861 | `tXWnO5HECj+Na/pCOn3tMvuCGWp1WWxILnG3mqmC/1E=` |
| 2026-12-17 09:18 | Job 3: the agent buys a dataset for 0.2 | PAID | 2344862 | `mluikBUNwfX4VxVUb1J4sNzlqabhRK8NUPtBeIkrk94=` |
| 2026-12-17 09:18 | Job 3: the agent asks for 0.4, above the approval threshold | PENDING_APPROVAL | 2344864 | `cgdXuABR987GpgdXpt2wfcUaeu10t9O0FRXKXYZvZk8=` |
| 2026-12-17 09:18 | Job 3: the owner approves the 0.4 payment | PAID | 2344866 | `qB9FSfYf0KnkRLs+Pxlt69wISNjoVususC8BYosmRvA=` |
| 2026-12-17 09:19 | Job 3: the agent asks for 1.0, more than its limit has left | DENIED AGENT_LIMIT_EXCEEDED | 2344868 | `UEl9mPYAOQ2Yy4dpjZBSKHV4Vf0Awq5J9ggfsjgu3Pg=` |
| 2026-12-17 09:19 | Job 3: the agent asks for 0.35, which waits for the owner | PENDING_APPROVAL | 2344870 | `wE+qUbc1ObLXjAF5AHC3nzmHP3pYEitGSwNJa/yuaHU=` |
