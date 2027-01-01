# Night Drive

Night Drive is an interactive driving visualization built with React Three Fiber. The city, cars and route are generated in 3D and run in the browser.

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Run `npm test` for lane-change regression tests and `npm run build` to type-check and build the production site. Vercel uses the Vite preset and serves the `dist` folder.

## Controls

- Use **↑** to raise the target speed and **↓** to brake. The car accelerates or slows over time and slows for a vehicle ahead.
- Use **←** or **→**, or the **Change lane** controls at the lower left, to change lanes. The panel shows your requested lane and whether a merge is in progress or waiting for traffic. A pending request can be canceled. Nearby traffic can pass slower cars on its own.
- **Auto Lane Change** is on by default. When you approach slower traffic, the green ribbon and chevrons preview a pass. The car rechecks the gap and merges automatically. Turn it off to keep the preview in advisory mode. The arrows override a pending automatic pass. If a merge is already underway, the car completes that move before taking your next request.
- The map follows the simulated road and shows the distance to the next bend.
- The right-side controls switch day and night, select the Chase, Drone or Street camera, open the GPS panel and toggle focus mode.
- Pause and reset are in the bottom toolbar. The scene starts paused when reduced motion is enabled.

## Device location

Select **Enable device GPS** inside the GPS panel to request permission. When available, the panel displays current coordinates, reported accuracy, device speed and the time of the last fix. Readings stay in the tab and can be stopped with **Disconnect GPS**. The GPS data is displayed separately from the simulated route and speedometer. The demo has no vehicle telemetry integration.

## Source

- `src/simulation.ts` handles movement, following distance and passing.
- `src/course.ts` defines the route geometry and bend locations used by both views.
- `src/DriveScene.tsx`, `src/Car.tsx` and `src/Street.tsx` render and animate the scene.
- `src/surfaces.ts` and `src/lighting.ts` generate the surface textures, window and paint reflections, and street lighting materials.
- `src/RouteMap.tsx` renders the SVG route preview.
- `src/deviceLocation.ts` manages the opt-in GPS watch.
- `src/main.tsx` and `src/styles.css` define the dashboard.

The 3D scene requires WebGL 2.
