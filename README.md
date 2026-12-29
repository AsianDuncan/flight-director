# flight-director

A flight director simulator for the browser. Set a target altitude, direction and climb rate, then
steer until the pink bars are centred. For learning, not real flight.

## Run it

Needs Node 22 or newer.

    npm install
    npm run dev

Then open the address it prints. `npm test` runs the tests.

## Reading the display

- **Cross-pointer:** horizontal bar up means pitch up; vertical bar left means bank left.
- **V-bar:** the V moves for pitch and tilts for bank. Tuck the yellow aircraft into it.
- **Centred:** you are flying the commanded attitude, which can be mid-turn or mid-climb.
- **Heading** points the nose at your target. **Ground track** also corrects for wind.

## How it works

- `src/guidance.ts` turns sensor readings and targets into a pitch and bank command.
- `src/aircraft.ts` simulates the aircraft, wind and sensors.
- `src/display.ts` draws the horizon, bars and tapes.

Simplified on purpose: airspeed is held for you, directions are magnetic with no variation, and
there is no stall, turbulence, or ILS and VOR guidance.
