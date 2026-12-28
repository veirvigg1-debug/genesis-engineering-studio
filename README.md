# GENESIS | Engineering Decision Studio
[Launch the interactive simulation](https://genesis-engineering-studio.netlify.app/) · [Project guide](docs/GENESIS_LinkedIn_Project_Guide.pdf) · [Validation report](docs/GENESIS_Validation_Report.pdf)

![GENESIS workflow](social-preview.png)

GENESIS is a browser-based chemical engineering screening prototype for known water, hot-water, and material feeds. It converts measurements and explicitly confirmed units into screened datasets, candidate process routes, conceptual equipment layouts, balances and approximate operating economics.

## Run locally
Open `index.html` in a modern browser; alternatively run `python -m http.server 8000` from the repository root and open http://localhost:8000. Core calculations require no server or API key. Live USGS data requires an internet connection.

## Try the water demo
Upload [the synthetic CSV](data/GENESIS_Water_Test_Dataset.csv) in Water & Heat > Intake. Select Aqueous feed, timestamp, conductance_us_cm, temperature_c, µS/cm at 25°C and °C. Compile with default assumptions. 16 rows enter; 12 pass data screening and 4 are quarantined (missing, negative, outlier, duplicate timestamp).

| Output | Default 100 mg/L TDS proxy limit | 1 mg/L limit |
|---|---:|---:|
| Selected process | RO | Two-pass RO |
| Product proxy (mg/L) | 8.41425 | 0.2524275 |
| Product flow (m³/h) | 8.5 | 7.225 |
| Variable cost ($/m³) | 0.56699 | 0.76346 |

The lower proxy is 97% lower than single-pass RO in this synthetic case. Conductance is converted to an estimated TDS proxy with a user-specified factor; the model does not identify unknown chemicals or establish water safety.

## Numerical verification
Requires Node.js 20+ and Python 3. Install Python dependencies, then run from the repository root:

```sh
python -m pip install -r requirements.txt
cd verification
node verify.js
python independent_check.py
node extended.js
python balance_sensitivity.py
node custom_dataset_test.js
```

The release validation includes 58 original assertions and 36 expanded tests, 155 operating scenarios and 135 economic scenarios, and 1,994 independent scalar checks across 318 feasible modeled routes and economic scenarios. Counts refer to different, overlapping categories, not distinct physical experiments. The deployed HTML has updated header and sharing metadata after the report; numerical engine equations are unchanged.

## Evidence and limitations
- Live USGS station 01646500 was observed with a provisional, timestamp-matched 190 µS/cm / 6.8 °C reading. A manually captured [observation](data/live_observation.csv) is provided, not a raw API archive. Live availability and long-term polling are not guaranteed.
- See [verification](verification/) for model modules, scripts, results, sensitivity analyses and Aspen Plus handoff. Aspen Plus has **not been run**.
- The RO and capture models use explicit rejection, purity, yield and cost assumptions. Third-party experimental comparisons are limited, not calibration or industrial validation. See the report's citations.
- No physical plant, certified product, construction authorization or equipment control is claimed. Use only for educational engineering screening.

The included source is provided for project review. No software redistribution license has been selected.
