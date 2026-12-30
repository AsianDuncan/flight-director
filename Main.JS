// ==UserScript==
// @name         Flight director for GeoFS
// @namespace    flight-director
// @version      1.0
// @description  Adds flight director bars to the cockpit display of the GeoFS Boeing 737-700 and 777-300ER, and the Airbus A320neo, A350 and A380.
// @match        https://www.geo-fs.com/geofs.php*
// @match        https://geo-fs.com/geofs.php*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(function() {
	// src/geofs/attach.ts
	/**
	* Draws on top of a GeoFS cockpit display once GeoFS has loaded. `loadedKey` marks the page, because
	* running a script twice would draw everything twice.
	*/
	function addToDisplay(page, display, loadedKey, draw) {
		const marks = page;
		if (marks[loadedKey]) return;
		marks[loadedKey] = true;
		const wait = setInterval(() => {
			const renderers = page.instruments?.renderers;
			const drawDisplay = renderers?.[display];
			if (!drawDisplay || !page.geofs?.aircraft?.instance) return;
			clearInterval(wait);
			renderers[display] = function(renderer) {
				drawDisplay.call(this, renderer);
				try {
					draw(renderer.canvasAPI.context);
				} catch (error) {
					console.error("[flight director]", error);
				}
			};
		}, 500);
	}
	// src/flight-math.ts
	var DEG = Math.PI / 180;
	/** Feet per minute in one knot. */
	var FPM_PER_KNOT = 6076.12 / 60;
	var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
	/** Shortest signed angle, so 350 to 010 is a 20 degree right turn. */
	var wrap180 = (deg) => ((deg + 180) % 360 + 360) % 360 - 180;
	// src/geofs/bars.ts
	/** Where GeoFS draws the aircraft symbol, and its pitch scale. The same on its Airbus and Boeing displays. */
	var CENTRE = {
		x: 223,
		y: 245
	};
	var PX_PER_PITCH_DEGREE = 5;
	var PX_PER_BANK_DEGREE = 2.4;
	var TRAVEL = 60;
	var MODE_GREEN = "#00ff08";
	var AIRBUS_BARS = {
		color: "#00ff08",
		halfWidth: 62,
		halfHeight: 62
	};
	var BOEING_BARS = {
		color: "#ff00ff",
		halfWidth: 76,
		halfHeight: 67
	};
	/** Bar offsets from the aircraft symbol in pixels. Up is negative, as on any canvas. */
	function barOffsets(now, command) {
		return {
			x: clamp((command.bankDeg - now.bankDeg) * PX_PER_BANK_DEGREE, -60, TRAVEL),
			y: command.pitchDeg === null ? null : clamp((now.pitchDeg - command.pitchDeg) * PX_PER_PITCH_DEGREE, -60, TRAVEL)
		};
	}
	function drawBars(g, now, command, style) {
		const { x, y } = barOffsets(now, command);
		g.save();
		g.lineCap = "butt";
		g.lineWidth = 4;
		g.strokeStyle = style.color;
		g.beginPath();
		if (y !== null) {
			g.moveTo(CENTRE.x - style.halfWidth, CENTRE.y + y);
			g.lineTo(CENTRE.x + style.halfWidth, CENTRE.y + y);
		}
		g.moveTo(CENTRE.x + x, CENTRE.y - style.halfHeight);
		g.lineTo(CENTRE.x + x, CENTRE.y + style.halfHeight);
		g.stroke();
		g.restore();
	}
	/** What the bars are following, where the Boeing display shows its roll and pitch modes. */
	function drawModes(g, roll, pitch) {
		g.save();
		g.fillStyle = MODE_GREEN;
		g.textAlign = "center";
		g.font = "18px sans-serif";
		g.fillText(roll, 230, 20);
		g.fillText(pitch, 325, 20);
		g.restore();
	}
	/** The box the sidestick cross can travel in: half width and half height. */
	var BOX = {
		x: 94,
		y: 75
	};
	var CORNER = 17;
	/** The Airbus ground picture: four corners, and a cross that moves with the sidestick. */
	function drawGroundStick(g, pitch, roll) {
		const x = CENTRE.x + clamp(roll, -1, 1) * BOX.x;
		const y = CENTRE.y - clamp(pitch, -1, 1) * BOX.y;
		g.save();
		g.lineCap = "butt";
		g.lineWidth = 3;
		g.strokeStyle = "#fff";
		g.beginPath();
		for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
			const cx = CENTRE.x + sx * BOX.x;
			const cy = CENTRE.y + sy * BOX.y;
			g.moveTo(cx - sx * CORNER, cy);
			g.lineTo(cx, cy);
			g.lineTo(cx, cy - sy * CORNER);
		}
		for (const [dx, dy] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1]
		]) {
			g.moveTo(x + dx * 5, y + dy * 5);
			g.lineTo(x + dx * 18, y + dy * 18);
		}
		g.stroke();
		g.restore();
	}
	// src/geofs/geofs.ts
	/** GeoFS's own A380, A350 (its 67 m model is the -900) and A320neo. All three draw the same cockpit display. */
	var AIRBUS_IDS = [
		"10",
		"24",
		"33"
	];
	var isAirbus = (page) => AIRBUS_IDS.includes(String(page.geofs?.aircraft?.instance?.id));
	/** GeoFS's own 737-700 and 777-300ER. The other 777-300ER in its list, 240, has no cockpit display to draw on. */
	var BOEING_IDS = ["4", "25"];
	var isBoeing = (page) => BOEING_IDS.includes(String(page.geofs?.aircraft?.instance?.id));
	var inCockpitView = (page) => page.geofs?.camera?.currentModeName === "cockpit";
	/** GeoFS reports nose up and right bank as negative, so both are flipped here. */
	function readAircraft(page, timeS) {
		const v = page.geofs?.animation?.values;
		if (!v) return null;
		const reading = {
			timeS,
			altitudeFt: v.altitude,
			headingDeg: v.heading360,
			pitchDeg: -v.atilt,
			bankDeg: -v.aroll,
			trueAirspeedKt: v.ktas,
			verticalSpeedFpm: v.verticalSpeed
		};
		return Object.values(reading).every(Number.isFinite) ? reading : null;
	}
	/** The direction the aircraft moves over the ground. In a crosswind it differs from the heading. */
	function groundTrack(page) {
		const [east, north] = page.geofs?.aircraft?.instance?.velocity ?? [];
		if (!Number.isFinite(east) || !Number.isFinite(north) || Math.hypot(east, north) < 1) return null;
		return (Math.atan2(east, north) / DEG + 360) % 360;
	}
	var isAirborne = (page) => {
		const height = page.geofs?.animation?.values?.haglFeet;
		return !page.geofs?.aircraft?.instance?.groundContact && height !== void 0 && height > 50;
	};
	var isOnGround = (page) => page.geofs?.aircraft?.instance?.groundContact === true;
	/** What the autopilot is flying to right now, or null while it is off. */
	function autopilotTargets(page) {
		const ap = page.geofs?.autopilot;
		if (!ap?.on || !ap.values) return null;
		return {
			headingDeg: Number(ap.values.course),
			verticalSpeedFpm: ap.targetVerticalSpeed ?? 0
		};
	}
	// src/geofs/guidance.ts
	var LIMITS = {
		pitchUpDeg: 18,
		pitchDownDeg: 10,
		bankDeg: 25
	};
	/** 1500 ft/min starts levelling off 250 ft early, which suits a heavy jet. */
	var FPM_PER_FOOT = 6;
	var MAX_FPM = 1800;
	var AOA_SMOOTHING_S = 2;
	/**
	* Works out the pitch and bank to fly. The nose-up angle needed for level flight depends on
	* weight, speed, flaps and bank, so it is measured from the aircraft instead of assumed.
	*/
	function createGuidance() {
		let aoaDeg = null;
		let lastS = 0;
		return (r, t) => {
			const feetPerMinute = Math.max(r.trueAirspeedKt, 60) * FPM_PER_KNOT;
			const climbAngle = (fpm) => Math.asin(clamp(fpm / feetPerMinute, -1, 1)) / DEG;
			const measured = r.pitchDeg - climbAngle(r.verticalSpeedFpm);
			const dt = r.timeS - lastS;
			aoaDeg = aoaDeg === null || dt < 0 || dt > 5 ? measured : aoaDeg + (measured - aoaDeg) * (1 - Math.exp(-dt / AOA_SMOOTHING_S));
			lastS = r.timeS;
			const rate = t.verticalSpeedFpm ?? (t.altitudeFt === void 0 ? null : clamp((t.altitudeFt - r.altitudeFt) * FPM_PER_FOOT, -1800, MAX_FPM));
			return {
				pitchDeg: rate === null ? null : clamp(climbAngle(rate) + aoaDeg, -LIMITS.pitchDownDeg, LIMITS.pitchUpDeg),
				bankDeg: clamp(wrap180(t.headingDeg - r.headingDeg), -LIMITS.bankDeg, LIMITS.bankDeg)
			};
		};
	}
	// src/geofs/route.ts
	var M_PER_NM = 1852;
	var FT_PER_M = 3.28084;
	/** Great circle distance and bearing, for legs whose radio beacon is out of range. */
	function legTo([lat, lon], to) {
		const a = lat * DEG;
		const b = Number(to.lat) * DEG;
		const dLon = (Number(to.lon) - lon) * DEG;
		const h = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(dLon / 2) ** 2;
		return {
			bearingDeg: (Math.atan2(Math.sin(dLon) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dLon)) / DEG + 360) % 360,
			distanceNm: 12742e3 * Math.asin(Math.sqrt(h)) / M_PER_NM
		};
	}
	/** "FL120" or "12000" in feet. GeoFS stores 0 for both runways, which is not a height to fly. */
	function altitudeOf(w) {
		if (w.type === "DPT" || w.type === "DST") return void 0;
		const text = String(w.alt ?? "").trim().toUpperCase();
		const feet = text.startsWith("FL") ? parseInt(text.slice(2), 10) * 100 : parseInt(text, 10);
		return Number.isFinite(feet) ? feet : void 0;
	}
	/** This waypoint's altitude, else the last one passed, else the next one ahead. */
	function routeAltitude(route, index) {
		const known = route.map(altitudeOf);
		return known.slice(0, index + 1).reverse().find((a) => a !== void 0) ?? known.slice(index + 1).find((a) => a !== void 0);
	}
	var hasPosition = (w) => [w.lat, w.lon].every((v) => String(v ?? "") !== "");
	/**
	* Follows the GeoFS flight plan with the autopilot off, steering the way the GeoFS autopilot
	* does in NAV mode. Gives null only with no route. After the last waypoint it holds the direction
	* and altitude the aircraft had there.
	*/
	function createRoute(page) {
		let finished = null;
		return () => {
			const plan = page.geofs?.flightPlan;
			const aircraft = page.geofs?.aircraft?.instance;
			const route = plan?.waypointArray ?? [];
			const next = route.find((w) => w === plan?.trackedWaypoint) ?? route.find(hasPosition);
			if (!next || !aircraft?.llaLocation) {
				finished = null;
				return null;
			}
			const index = route.indexOf(next);
			const leg = legTo(aircraft.llaLocation, next);
			const unit = page.geofs?.nav?.currentNAVUnit;
			const beam = unit?.inRange && unit.LNAV ? unit : null;
			if (finished?.waypoint !== next) finished = null;
			if (index === route.length - 1 && (beam?.VNAV ? beam.direction === "from" : leg.distanceNm < 1)) finished ??= {
				waypoint: next,
				hold: {
					onBeam: false,
					belowGlideslopeDeg: null,
					headingDeg: groundTrack(page) ?? page.geofs?.animation?.values?.heading360 ?? leg.bearingDeg,
					altitudeFt: aircraft.llaLocation[2] * FT_PER_M
				}
			};
			if (finished) return finished.hold;
			const steady = beam?.VNAV ? clamp(beam.height * FT_PER_M / 300, 0, 1) : 1;
			const headingDeg = beam ? beam.course + clamp(10 * beam.courseDeviation * steady, -45, 45) : leg.bearingDeg;
			const speed = aircraft.groundSpeed ?? 0;
			if (beam?.VNAV && beam.distance > 0) {
				const direct = -(beam.height / beam.distance) * speed * 60 * FT_PER_M;
				return {
					onBeam: true,
					belowGlideslopeDeg: beam.glideAngleDeviation,
					headingDeg,
					verticalSpeedFpm: direct + beam.glideAngleDeviation * speed * 10 * steady
				};
			}
			return {
				onBeam: beam !== null,
				belowGlideslopeDeg: null,
				headingDeg,
				altitudeFt: routeAltitude(route, index)
			};
		};
	}
	// src/geofs/airbus.ts
	var page$1 = window;
	function createAirbus() {
		const guide = createGuidance();
		const route = createRoute(page$1);
		return (g) => {
			if (!isAirbus(page$1)) return;
			if (isOnGround(page$1)) return drawGroundStick(g, page$1.controls?.pitch ?? 0, page$1.controls?.roll ?? 0);
			const targets = autopilotTargets(page$1) ?? route();
			const now = readAircraft(page$1, performance.now() / 1e3);
			if (targets && now && isAirborne(page$1)) drawBars(g, now, guide(now, targets), AIRBUS_BARS);
		};
	}
	addToDisplay(page$1, "PFDAirbus", "a350FlightDirectorLoaded", createAirbus());
	// src/geofs/boeing.ts
	var page = window;
	/** Shows bars only in the cockpit view, while the autopilot is on or the nav map has a route, on the ground too. */
	function createBoeing() {
		const guide = createGuidance();
		const route = createRoute(page);
		return (g) => {
			if (!isBoeing(page) || !inCockpitView(page)) return;
			const now = readAircraft(page, performance.now() / 1e3);
			if (!now) return;
			const autopilot = autopilotTargets(page);
			const path = autopilot ? null : route();
			const targets = autopilot ?? path;
			if (!targets) return;
			const onGround = isOnGround(page);
			const track = autopilot || onGround ? now.headingDeg : groundTrack(page) ?? now.headingDeg;
			const command = guide({
				...now,
				headingDeg: track
			}, targets);
			drawBars(g, now, onGround ? {
				...command,
				bankDeg: 0
			} : command, BOEING_BARS);
			if (path) drawModes(g, path.onBeam ? "VOR/LOC" : "LNAV", path.belowGlideslopeDeg !== null ? "G/S" : path.altitudeFt === void 0 ? "" : "VNAV");
		};
	}
	addToDisplay(page, "PFDBoeing", "boeing777FlightDirectorLoaded", createBoeing());
})();
