"use strict";
/* Pont sécurisé entre l'interface et le processus principal (aucun accès Node côté page). */
const { contextBridge, ipcRenderer } = require("electron");
const on = ch => cb => { const f = (_e, ...a) => cb(...a); ipcRenderer.on(ch, f); return () => ipcRenderer.removeListener(ch, f); };
contextBridge.exposeInMainWorld("du100", {
  account: { get: () => ipcRenderer.invoke("account:get"), login: () => ipcRenderer.invoke("account:login"), logout: () => ipcRenderer.invoke("account:logout") },
  server: { status: () => ipcRenderer.invoke("server:status"), manifest: () => ipcRenderer.invoke("server:manifest"), localMods: () => ipcRenderer.invoke("mods:local") },
  settings: { get: () => ipcRenderer.invoke("settings:get"), set: s => ipcRenderer.invoke("settings:set", s) },
  game: { play: () => ipcRenderer.invoke("game:play"), onProgress: on("game:progress"), onState: on("game:state"), onLog: on("game:log") },
  open: { folder: w => ipcRenderer.invoke("open:folder", w), url: u => ipcRenderer.invoke("open:url", u) },
  repair: () => ipcRenderer.invoke("repair"),
  win: { minimize: () => ipcRenderer.send("win:minimize"), close: () => ipcRenderer.send("win:close") },
  update: { onReady: on("update:ready"), install: () => ipcRenderer.send("update:install") },
});
