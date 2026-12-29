# flight-director
A flight director for both airbus and Boeing I hope its good.
The Aircafts that work with the FD are.
AIRBUS
A320 NEO
A350-900
A380-800
(Maybe more Airbus planes soon)

BOEING 
737
747
767
777
787

Flight director bars for **Boeings and the Airbus A380, A350-900 and A320neo in GeoFS**, drawn on the cockpit display.
For flight simulation only.

## Use it in GeoFS

1. Install the Tampermonkey browser extension.
2. Run `npm install` and `npm run build:geofs`.
3. In Tampermonkey, create a new script and paste in `dist-geofs/flight-director.user.js`.
4. Open GeoFS, choose one of the planes below and switch to the cockpit view.

### Airbus: green bars

- **On the ground:** corner brackets, and a white cross that moves with the stick.
- **Autopilot on:** green bars follow the GeoFS autopilot.
- **Autopilot off, with a nav route:** bars follow the route. Waypoint altitudes drive the horizontal
  bar; without any, only the turn bar shows. An ILS runway at the end gives glideslope guidance.
- **Neither:** no bars.

Bars appear above 50 ft. Works on GeoFS's own A380 (aircraft 10), A350 (24, whose model is the length
of a -900) and A320neo (33). Community versions of these planes are not supported.

### Boeing: purple bars

- **Takeoff:** at takeoff power the pitch bar sits low, then calls for 15 degrees up at 60 knots. After
  liftoff it moves to hold your speed. The bars keep the runway heading, and can turn onto a route from
  400 ft. This ends at 1,500 ft.
- **On the way:** the bars follow the autopilot, or the nav route when it is off, as on the Airbus.
- **Approach:** a route that ends at an ILS runway gives localizer and glideslope guidance.
- **Go-around:** on the approach with the gear down, push to full power. The bars call for a climb straight
  ahead for 1,000 ft, and do not go back to the glideslope until you are on it again.
- **Touchdown:** the bars go away in the last 50 ft. Look outside and land.

With the autopilot off, the green words at the top say what the bars follow: TO/GA, LNAV, VNAV, VOR/LOC
or G/S. Works on Boeings with the GeoFS cockpit display: 737-700, 737-600, 737-400, 737-800 Spice9,
737 Max 8 TUI, 747-400, 747-400D, 747-400 LCF, 747-8i, 767-400, 777-300ER (aircraft 25), 777 Freighter,
787-9 Spice9 and 787-10. Other Boeings have no display to draw on.

### Check the bars

The bars are only as good as what they are following. Check them against your speed, height, the
glideslope and the ground. There is no low-speed protection on the approach or the route.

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
