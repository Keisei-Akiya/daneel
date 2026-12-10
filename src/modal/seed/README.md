# Seed workflow data

Upload both files to the `hermes-models` Modal Volume at `/daneel/workflows/` (mounted as `/models`):

```sh
modal volume put hermes-models seed/two_images.json /daneel/workflows/two_images.json
modal volume put hermes-models seed/two_images.slots.json /daneel/workflows/two_images.slots.json
```

Execution reads these files from the mounted Volume; this directory is seed data only.
