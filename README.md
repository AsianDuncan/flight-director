# flight-director

Flight director bars for the **Airbus A350-900 in GeoFS**, drawn on the cockpit display.
For flight simulation only.

## Use it in GeoFS

1. Install the Tampermonkey browser extension.
2. Run `npm install` and `npm run build:geofs`.
3. In Tampermonkey, create a new script and paste in `dist-geofs/a350-900-flight-director.user.js`.
4. Open GeoFS, choose **Airbus A350** and switch to the cockpit view.

- **On the ground:** corner brackets, and a white cross that moves with the stick.
- **Autopilot on:** green bars follow the GeoFS autopilot.
- **Autopilot off, with a nav route:** bars follow the route. Waypoint altitudes drive the horizontal
  bar; without any, only the turn bar shows. An ILS runway at the end gives glideslope guidance.
- **Neither:** no bars.

Bars appear above 50 ft. There is no low-speed protection, so watch your airspeed.

It works only on GeoFS's own Airbus A350 (aircraft 24), whose model is the length of a -900. The
community "Airbus A350-900" (aircraft 239) is not supported.

The code is in `src/geofs/`. GeoFS has no published add-on API, so a GeoFS update can break it.

## Practice page

A separate simulator in the browser, with a simple light aircraft. Set a target altitude,
direction and climb rate, then steer until the pink bars are centred.

### Run it

Needs Node 22 or newer.

    npm install
    npm run dev

Then open the address it prints. `npm test` runs the tests.

### Reading the display

- **Cross-pointer:** horizontal bar up means pitch up; vertical bar left means bank left.
- **V-bar:** the V moves for pitch and tilts for bank. Tuck the yellow aircraft into it.
- **Centred:** you are flying the commanded attitude, which can be mid-turn or mid-climb.
- **Heading** points the nose at your target. **Ground track** also corrects for wind.

### How it works

- `src/guidance.ts` turns sensor readings and targets into a pitch and bank command.
- `src/aircraft.ts` simulates the aircraft, wind and sensors.
- `src/display.ts` draws the horizon, bars and tapes.

Simplified on purpose: airspeed is held for you, directions are magnetic with no variation, and
there is no stall, turbulence, or ILS and VOR guidance.
