// Starts a module Web Worker from a URL that Vite gives us via `?worker&url`:
//
//   import helloWorkerUrl from '@/workers/hello.worker?worker&url';
//   const worker = createModuleWorker(helloWorkerUrl);
//
// Browsers only start a worker from a same-origin script. In production the
// built worker is served by the app itself, so the URL is used directly. In
// dev the page comes from the Rust server (127.0.0.1:8000) while Vite serves
// scripts from its own origin (localhost:5173), so we start the worker from a
// one-line same-origin blob module that imports the real script. Module
// imports may cross origins (Vite's dev server allows it with CORS), so the
// worker then runs Vite's module as usual.
export function createModuleWorker(workerUrl: string, name?: string): Worker {
    const url = new URL(workerUrl, import.meta.url);

    if (url.origin === location.origin) {
        return new Worker(url, { type: 'module', name });
    }

    const shim = new Blob([`import ${JSON.stringify(url.href)};`], { type: 'text/javascript' });
    const shimUrl = URL.createObjectURL(shim);
    const worker = new Worker(shimUrl, { type: 'module', name });
    URL.revokeObjectURL(shimUrl);

    return worker;
}
