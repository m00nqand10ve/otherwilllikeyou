/** Self-contained public module. Shared assets live inside this directory, never in a private parent. */
import {defineConfig} from 'vite';
export default defineConfig({
  base:'./',
  publicDir:'assets',
  build:{copyPublicDir:false},
});
