# Credits

The MIT licence covers the code in this repository. The material below comes from other people. It was cropped, resampled and re-encoded for the game. None of these organisations endorses it.

## Terrain in `data/`

| Folder | Source | Terms as we understand them |
|---|---|---|
| `earth` | [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program) lidar, and a 2022 photo from the [USDA National Agriculture Imagery Program](https://naip-usdaonline.hub.arcgis.com/) | US government data. NAIP is [described as public domain](https://developers.google.com/earth-engine/datasets/catalog/USDA_NAIP_DOQQ). |
| `alps`, nearby | [swissALTI3D](https://www.swisstopo.admin.ch/en/height-model-swissalti3d), [swissSURFACE3D raster](https://www.swisstopo.admin.ch/en/height-model-swisssurface3d-raster) and [SWISSIMAGE](https://www.swisstopo.admin.ch/en/orthoimage-swissimage-10). Source: Federal Office of Topography swisstopo | [Free to use, also commercially, with the source named](https://www.swisstopo.admin.ch/en/terms-and-conditions) |
| `alps`, far away | [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/): © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. [Sentinel-2](https://registry.opendata.aws/sentinel-2-l2a-cogs/): contains modified Copernicus Sentinel data 2026 | Free to use with these credits |

Fallowmere (`circuit`), Port Velane (`harbour`) and Castelmira (`castelmira`) are made by this game's own code and scripts. Their places, companies and people are invented. The spectators of Castelmira (`data/castelmira/crowd.webp`) are our own figures, made by `tools/blender/townsfolk.py`.

If you own any of this material and something here is wrong, please open an issue.

## Recordings in `data/sound/`

All are released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) by their makers on Freesound. `tools/sound/clips.sh` cut them from the site's public previews. All other sound is synthesized in `js/soundbank.js` and `js/audio.js`.

| File | Recording | By |
|---|---|---|
| `crash`, `crash2` | [Various side swipes and metallic crashes](https://freesound.org/s/675850/) | craigsmith |
| `debris` | [Fall debris (crash)](https://freesound.org/s/703248/) | xkeril |
| `gravel` | [Tires on Gravel Road 1](https://freesound.org/s/251661/) | OBXJohn |
| `scrape` | [Metal Rail Scrape Mono](https://freesound.org/s/385939/) | Pól |
| `wrench` | [Air Impact Wrench](https://freesound.org/s/349398/) | sevenbsb |
| `squeal`, `squeal2` | [Screeching tyres](https://freesound.org/s/614627/), rubber dragged over tiles, as film sound is made | johnnydekk |
| `crowd` | [MLB Crowd Cheer](https://freesound.org/s/649156/) | tylermyers1992 |
| `cheer` | [Large Crowd Screaming and Whistling](https://freesound.org/s/480725/) | craigsmith |
| `birds` | [Single Skylark](https://freesound.org/s/387426/) | Kinoton |

## Photographs behind the detailed circuit

All CC0 (public domain dedication). Changed by `tools/blender/pictures.py` and stored in `data/circuit/fine/`.

- `asphalt-c.webp`, `asphalt-h.webp`: [asphalt_track](https://polyhaven.com/a/asphalt_track), Poly Haven, CC0.
- `wear-c.webp`: [asphalt_04](https://polyhaven.com/a/asphalt_04), Poly Haven, CC0.
- `gravel-c.webp`, `gravel-h.webp`: [gravel_floor](https://polyhaven.com/a/gravel_floor), Poly Haven, CC0.
- `grass-c.webp`, `grass-h.webp`: [Grass004](https://ambientcg.com/view?id=Grass004), ambientCG, CC0.
- `sky.webp`: [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), Poly Haven, CC0.

The trees, spectators, barriers, stands and baked light in the same folder are our own, made by the scripts in `tools/blender/`.

## Loaded from a CDN

- [three.js](https://threejs.org) 0.180, MIT.
- [PeerJS](https://peerjs.com) 1.5.5, MIT. Loaded only when you race friends.
- [Barlow](https://fontsource.org/fonts/barlow) font, SIL Open Font License.
- **Logo**: made for this game. The letters are Barlow ExtraBold Italic, drawn as outlines and leaned further; the F is our own shape. Files in `assets/brand`.

Sources for the facts and numbers are listed in the game under **Real numbers**.

## Trailer

Filmed in the game with extra cameras and lens effects. The music is our own, made in code. The commentary is synthetic: the voices were invented from a written description with [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) 1.7B, Apache 2.0, on our own computer. No recording of a person was used. Crowd sounds are the game's CC0 recordings above.
