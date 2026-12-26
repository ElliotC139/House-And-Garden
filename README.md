# House and garden

A 3D planner for our Taylor Wimpey **Canford** and its garden. It works on a phone and on a computer.

- **Plan**: an aerial floor plan of the ground floor, first floor and garden, with room names and sizes.
- **3D**: a dollhouse view you can spin round. Choose one floor at a time, or the whole house with its roof.
- **Walk**: a first-person view you look round like Street View. Drag to look around and tap the floor to walk there. On a computer you can also use W A S D or the arrow keys. There's a button for the stairs, and a switch for day or evening light.

## Layers

The **base** is the bare house: walls, floors, doors, windows, stairs, the roof, and the garden as built (lawn, patio, paths, fences). Base layers can be switched on and off, but you don't edit them in the app.

Everything else goes on **your layers**:

- *What we have*: furniture and garden things we already own.
- *Idea* layers: things we're thinking about. Switch them on and off to compare.

Pick an item from **Add**. Drag it into place, then set its exact width, depth, height, colour and how far it's raised off the floor. Turn it in steps of 15° or 90°. There's also a measuring tool and undo.

## Where the design is saved

When the app is opened as a Claude artifact, layers and items are saved in the artifact's database. The same design then shows on the phone and the desktop. When it's opened anywhere else, it's saved in that browser only. **More → Copy design** gives the whole design as text, for a backup or to paste back to Claude.

## Changing the house itself

The house is described in [`src/data/canford.ts`](src/data/canford.ts), and every measurement there is in metres. The room sizes come from published Canford brochure plans:

| Room | Size |
| --- | --- |
| Kitchen | 3.02 × 1.85 m |
| Living / dining | 4.73 × 3.98 m (the longer side runs front to back) |
| Bedroom 1 | 3.08 × 2.97 m |
| Bedroom 2 | 3.30 × 2.63 m |

The house is 3.98 m wide and 7.85 m deep inside. That comes from the brochure, and is confirmed by counting bricks in our photo of the front, by measuring the hall and stairs from the walk-through video, and by the published floor area. Doors, windows and built-in things are placed from the video, to within about 10 cm.

The furniture catalogue is in [`src/data/catalogue.ts`](src/data/catalogue.ts). The pieces we own are modelled in [`src/data/models.ts`](src/data/models.ts) from the walk-through video; each can be resized to real measurements.

If you change walls, windows, ceiling lights or anything built in, bake the light again (below). Moving furniture doesn't need it.

## How the realism works

- **Light**: [`tools/bake.c`](tools/bake.c) traces daylight and the evening lamps round the house and writes a 3D grid of light to `public/light`. Every surface looks its light up there ([`src/scene/light.ts`](src/scene/light.ts)). When you walk round in the evening, the ceiling lights and lamps near you are real lights with soft shadows, and the grid only adds the bounced light.
- **Materials**: [`tools/textures.py`](tools/textures.py) builds `public/tex` from [Poly Haven](https://polyhaven.com) scans (CC0) and close-ups of our own brick, fence, gravel, shed and sleepers.
- **Reflections**: the app takes an all-round picture of the room you're in, and mirrors, chrome and glass show that.
- **Our own pictures** (`public/own`) are deliberately not in this repository. Without them the frames show a drawn stand-in.

To bake: build, open `dist`, save `hg.viewer.bakeScene(false)` (day) and `(true)` (evening) as binary files, then:

```sh
cc -O3 -march=native -ffast-math -fopenmp tools/bake.c -o bake -lm
./bake day.scene day.raw 200 5 && gzip -9 -c day.raw > public/light/day.bin
./bake eve.scene eve.raw 200 5 1 && gzip -9 -c eve.raw > public/light/eve.bin
```

## Development

```sh
npm install
npm run dev      # local server (add --host to try it on a phone on the same Wi-Fi)
npm run build    # type-checks, then writes dist: index.html plus its textures and light
```

Built with [three.js](https://threejs.org) and Vite. Serve `dist` over http; it loads its textures and light from beside the page.
