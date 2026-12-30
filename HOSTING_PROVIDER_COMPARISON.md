# Hosting Provider Comparison

## Recommendation

**Recommended provider: Render**

Render is the best fit for this repository because it can run the existing Express process directly, supports Git-based deployments, provides encrypted environment variables, HTTPS and custom domains, offers EU regions, and has a simple paid always-on plan for an early-stage browser MVP.

The app is not serverless and should not be deployed as a static-only site. It needs a persistent Node process for Express API routes, bearer-token verification, OpenAI calls and subscription webhooks.

## Compared options

| Provider | Fit | UK/EU | Lowest realistic MVP cost | Strength | Limitation |
|---|---|---|---|---|---|
| Render | **Best** | Frankfurt/other managed regions | Always-on 512 MB Web Service from about US$7/month | Simple Git deploy, secrets, custom HTTPS, health checks, straightforward scaling | Bandwidth and larger instances add cost |
| Railway | Strong | Metre-based EU/US placement varies | About US$5/month Hobby minimum plus usage | Fast setup and useful scaling | Usage metering is less predictable; exact EU placement must be confirmed |
| Fly.io | Strong | Frankfurt and other European regions | From roughly US$2.19/month for a tiny always-on shared Machine | Best low-level regional flexibility and scaling | More operationally complex than Render; certificate and Machine setup require more care |
| DigitalOcean App Platform | Good | European regions | From US$5/month for a basic container | Predictable containers and managed HTTPS | 512 MB Basic tier may need a bump as traffic and AI routes grow |
| Google Cloud Run | Good | London/Frankfurt/Belgium and other European regions | Near US$0 at low request volume, then usage billed | Best scale-to-zero and scale-out economics | IAM, revisions and billing are more complex for a first deployment |
| Azure Container Apps | Good | UK South/West Europe | Consumption free grant, then usage billed | Strong enterprise scaling | More setup and account/configuration complexity |
| AWS App Runner | Good | London/European regions | Usage billed; no inexpensive managed minimum | Mature operations | Less economical and more complex than Render for this MVP |
| Northflank | Alternative | European regions | Free resources sandbox, then usage | Flexible workloads and autoscaling | More platform complexity and less predictable first deployment |
| Koyeb | Weaker | Frankfurt/Paris | Paid plans are a higher entry cost than Render/Railway | European edge deployment | Not the lowest-friction choice for this Node/Express MVP |
| Heroku | Legacy alternative | Europe region | About US$7/month Basic always-on | Mature Node deploys | Higher cost than Render or Fly for the same early-stage footprint |

## Cost estimate

Indicative December 2026 public pricing, subject to change:

- **Recommended Render MVP:** 512 MB Starter Web Service about US$7/month; standard 1 CPU/2 GB instance about US$25/month.
- Supabase is separate and must be reviewed under the existing live project plan.
- OpenAI usage is separate and can dominate cost if API traffic grows.
- Custom domain registration is separate and is not included.
- The repository's Express process should initially use one always-on instance. It does not need a managed database from the app host because Supabase supplies PostgreSQL.

## Decision risks

- Render's free tier is not suitable for reliable production authentication.
- A 512 MB instance is suitable for initial smoke testing but may need 1 GB/2 GB after real traffic.
- Supabase and OpenAI regions are separate from application-host region. Privacy and latency should be reviewed, not assumed from a Frankfurt app region.
- In-memory rate limiting is per process. It is insufficient for horizontally scaled deployments until moved to a shared store or provider edge protection.

