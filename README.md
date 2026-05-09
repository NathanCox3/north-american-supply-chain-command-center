# North American Supply Chain Risk Command Center

A portfolio-grade supply chain intelligence website for Canada, the U.S., Mexico, and global trade lanes. It combines route risk scoring, border wait monitoring, vessel intelligence, weather disruption signals, trade exposure, and scenario simulation.

## Run locally

```powershell
cd north-american-supply-chain-command-center
npm start
```

Then open `http://localhost:4188`.

## What works now

- Interactive control-room UI
- Custom source and destination city inputs for Canada/U.S. route analysis
- Route risk scoring from 0 to 100
- Scenario sliders for border delay, fuel shock, weather severity, and tariffs
- Updated-at timestamp so users can see when the dashboard last refreshed
- NOAA active weather alert ingestion
- U.S. Census International Trade API adapter with fallback data
- U.S.-Canada border monitor model
- Port congestion model
- AIS-ready vessel intelligence module with clearly labeled confidence levels

## Current bottlenecks

- True live AIS vessel positions require a provider API key, such as MarineTraffic, VesselFinder, VesselAPI, or Poseidon AIS.
- Exact company shipment location is usually private. You can estimate company exposure from public vessel/operator data, trade flows, and port activity, but confirmed cargo ownership usually requires paid visibility data.
- Real-time truck, rail, and individual container location is generally not public at scale.

## Resume framing

Built an interactive logistics intelligence dashboard using Node.js, public trade/weather APIs, modeled border/port feeds, and scenario analytics to score cross-border freight risk, estimate cost and delay impact, and visualize vessel and route exposure across North American supply chains.
