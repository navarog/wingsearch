// Where a local build with the AI-made pictures starts (the `ai-pack` configuration in
// angular.json: `npm run start:ai-pack`, `npm run build:ai-pack`). The public build starts at
// src/main.ts and reads nothing in this folder.
//
// The order of the two lines matters: the pack is added first, and the app starts after it.
import './add'
import '../main'
