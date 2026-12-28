# Aspen Plus comparison protocol - NOT RUN

No Aspen Plus installation/license was available in the execution environment. The following are reproducible *input specifications*, not Aspen files or output. Use licensed university access; save the actual simulation archive, version/property-method report and stream/block exports. Never treat a specified separator split as independent validation of separation physics.

## A. Water separation balance (generic component splitter)
- For this arithmetic comparison only, approximate water density as 1,000 kg/m³ and the conductivity-derived TDS proxy as NaCl. Actual ionic composition is unknown; electrolyte property models need composition, temperature and pressure characterization.
- Use a two-component feed (H2O and NaCl, 10,000 kg/h, 2.77875 kg/h NaCl; 18.4 °C). Model a generic component splitter at the prescribed stage splits in aspen_comparison_cases.csv. For two-pass RO, divide each pass independently, send first permeate to second. Combine both residual streams for overall closure. Compare total and component rates.
- Do not interpret the component splitter as a membrane simulation. A predictive RO comparison needs membrane permeabilities, surface area, concentration polarization, pressure drop, feed chemistry and vendor/pilot data.
- If the licensed simulator cannot represent the salt as the requested component with the selected property method, use an explicit inert surrogate for the arithmetic test and record that substitution; do not misrepresent the results.

## B. Direct heat recovery
- Two liquid-water feed streams at a pressure sufficient to remain liquid; use 2 bar as an explicit comparison assumption, not a design rating. Source 5,100 kg/h at 65.7 °C; sink 25 °C; model countercurrent heat exchange, specify 100 kW heat duty with no ambient loss. Sink flow 100*3600/(4.18*30) kg/h yields 55 °C in the constant-cp model. Compare source outlet 48.813 °C and sink outlet to enthalpy-based Aspen outputs, noting constant-property vs actual-property differences; verify terminal temperature differences ≥5 °C.
- For the heat pump only verify the first-law energy bookkeeping with source cooling and sink heating blocks and a 31.462866 kW work equivalent. Not a predictive refrigerant-cycle model. To independently predict COP, select refrigerant, compressor efficiency and pressure levels, condenser/evaporator approach, and losses; document assumptions.

## C. CO2 split
- Generic mass splitter only. Feed 1005 kg/h, 149.99625 kg/h CO2, remaining component as N2 surrogate; capture fraction 0.90, target product purity 0.95. See CSV. A full 30 wt% MEA absorption/stripping comparison requires validated reaction thermodynamics, composition, operating conditions, rate-based mass transfer, packing and heat duties. The test is a bookkeeping comparison, not an Aspen simulation of solvent capture.

## Acceptance
For prescribed splitter cases, provisional numerical tolerances: component and total flow relative difference ≤0.1% (absolute 0.001 kg/h near zero). Heat case: energy closure ≤0.1%; outlet temperature comparison within 1 °C as a screening target, not guaranteed. Record actual values, differences and reasons for any deviations. Leave result column blank until Aspen actually runs. The CSV values are GENESIS predictions only.
