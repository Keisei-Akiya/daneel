# Seed workflow data

Upload both files to the `hermes-models` Modal Volume at `/daneel/workflows/` (mounted as `/models`):

```sh
modal volume put hermes-models seed/face_clothes_pose.json /daneel/workflows/face_clothes_pose.json
modal volume put hermes-models seed/face_clothes_pose.slots.json /daneel/workflows/face_clothes_pose.slots.json
```

Execution reads these files from the mounted Volume; this directory is seed data only.