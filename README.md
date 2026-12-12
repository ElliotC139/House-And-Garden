# House and garden

A 3D planner for our Taylor Wimpey **Canford** and its garden. It works on a phone and on a computer.

- **Plan**: an aerial floor plan of the ground floor, first floor and garden, with room names and sizes.
- **3D**: a dollhouse view you can spin round. Choose one floor at a time, or the whole house with its roof.
- **Walk**: a first-person view you look round like Street View. Drag to look around and tap the floor to walk there. On a computer you can also use W A S D or the arrow keys. There's a button for the stairs.

## Layers

The **base** is the bare house: walls, floors, doors, windows, stairs, the roof, and the garden as built (lawn, patio, paths, drive, fences). Base layers can be switched on and off, but you don't edit them in the app.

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
| Living / dining | 4.73 × 3.98 m |
| Bedroom 1 | 3.08 × 2.97 m |
| Bedroom 2 | 3.30 × 2.63 m |

These parts are best guesses until they're checked against our photos and plans:

- where the stairs, WC, bathroom, doors and windows sit
- which way round the house is (handed)
- the size of the plot and garden

The furniture catalogue is in [`src/data/catalogue.ts`](src/data/catalogue.ts). Every item is made from simple shapes, so it can be resized to real measurements.

## Development

```sh
npm install
npm run dev      # local server (add --host to try it on a phone on the same Wi-Fi)
npm run build    # type-checks, then writes one self-contained dist/index.html
```

Built with [three.js](https://threejs.org) and Vite. The build inlines everything into one HTML file.
