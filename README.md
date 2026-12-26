# AI Tool

A lightweight, responsive AI image studio. The superhero prompt is ready to edit
or generate as soon as the page loads.

## Run locally

Serve this directory with any static web server, for example:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Deploy on Render

Create a Static Site for this repository. `render.yaml` configures the static
publish path and the single-page route. No build step or API key is required.

Image generation is provided by Pollinations and requires an internet
connection. The image request is made from the browser, so no provider secret is
stored in this repository. Prompts are enhanced with photographic details to
favor realistic-looking images.

The app provides 5 free image generations per local calendar day. The quota is
stored in browser local storage and resets automatically after local midnight.
