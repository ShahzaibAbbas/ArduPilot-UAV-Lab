# Survey planner and geofence

## Survey planner

The **Survey** tool (Simulate & Connect) plans a boustrophedon photo survey over a rectangle. Home is the takeoff position; the area centre can be offset north/east of home, and the flight lines follow the entered heading (degrees clockwise from north). **Use vehicle position** fills home from live telemetry when a vehicle reports a global position or a 3D GPS fix.

### Geometry

The camera points straight down with the image width across the flight lines.

| Quantity | Formula |
| --- | --- |
| Footprint across track | sensor width × altitude ÷ focal length |
| Footprint along track | sensor height × altitude ÷ focal length |
| Ground resolution (GSD) | the coarser of footprint ÷ pixels on each axis |
| Line spacing | footprint across × (1 − side overlap) |
| Trigger distance | footprint along × (1 − front overlap) |
| Line count | ⌈(area width − footprint across) ÷ line spacing⌉ + 1, at least 1 |

With that line count, the outer image edges reach both sides of the area. Flight time is route length ÷ survey speed. It includes the transit from home and back, but excludes climb, turns, and acceleration. Positions use a local flat-earth projection around home, and altitudes are heights above home, so ground resolution changes over sloped terrain.

Camera presets are generic sensor formats. Enter the installed camera's datasheet values for real flights.

### Generated mission

The mission is QGC WPL 110 with altitudes relative to home:

1. Home placeholder (item 0 is replaced by the vehicle's home on upload).
2. `NAV_TAKEOFF` to survey altitude; Plane uses a 15° minimum climb pitch.
3. `DO_CHANGE_SPEED`: airspeed for Plane, ground speed for Copter.
4. For each line: start waypoint, `DO_SET_CAM_TRIGG_DIST` at the trigger distance, end waypoint, then `DO_SET_CAM_TRIGG_DIST` 0 so no photos are taken in turns.
5. `RTL`.

Every generated file passes the same parser used for imports and MAVLink upload. Plans that exceed the 5,000-item mission limit are refused.

### Warnings

- Camera trigger interval shorter than the entered camera minimum, with the maximum speed that fits.
- Front overlap below 60% or side overlap below 50%.
- Altitude above 120 m, a common regulatory ceiling.
- Plane survey speed under 12 m/s, or line spacing under 40 m.
- Route beyond the geofence radius or ceiling, each less the fence margin.
- Flight time above 75% of the design's estimated cruise endurance, or above 100% of it.

Rover designs are refused because the planner generates aerial routes.

## Geofence

The geofence options sit in the SITL panel under the battery failsafe settings. A disabled fence adds nothing to exports, which leaves the vehicle's existing fence configuration untouched. When enabled, hardware and SITL parameter exports include:

| Parameter | Value |
| --- | --- |
| `FENCE_ENABLE` | 1 |
| `FENCE_TYPE` | 3 (max altitude + circle) for Copter/Plane; 2 (circle) for Rover |
| `FENCE_ACTION` | Vehicle-specific value for the selected breach action |
| `FENCE_RADIUS` | 30–10000 m, centred on home |
| `FENCE_ALT_MAX` | 10–1000 m above home (Copter/Plane only) |
| `FENCE_MARGIN` | 1–10 m |

Breach actions and values, from ArduPilot's [AC_Fence parameter metadata](https://github.com/ArduPilot/ardupilot/blob/master/libraries/AC_Fence/AC_Fence.cpp):

| Vehicle | Options |
| --- | --- |
| ArduCopter | Report only 0, RTL or Land 1, Always Land 2, SmartRTL or RTL or Land 3, Brake or Land 4 |
| ArduPlane | Report only 0, RTL 1, Guided 6 |
| Rover | Report only 0, RTL or Hold 1, Hold 2, SmartRTL or RTL or Hold 3 |

Design validation reports invalid values and unsupported actions as errors. It warns when the mission altitude reaches the ceiling less the margin. It also warns when the GPS-denied scenario is selected, because ArduPilot will not arm with a circular fence until it has a position estimate.

Polygon inclusion/exclusion fences, `FENCE_AUTOENABLE`, and minimum-altitude floors are not generated. Configure them in a ground station when needed.

## Verification

`npm test` includes `server/geofence.test.js`, `scripts/survey-planner.test.mjs`, and a parameter-export case in `server/sitl.test.js`. A browser check on isolated ports covered survey metrics, the route and fence preview, mission hand-off, stale-route detection, the fence controls, and `FENCE_*` entries in the Params panel. Generated routes and fence values were not flown in ArduPilot SITL.
