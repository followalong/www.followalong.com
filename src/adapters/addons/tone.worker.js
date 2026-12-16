/* global TransformStream, BigInt, BigInt64Array */

// Judges one headline at a time. Both files come from a fixed revision and
// are kept on the device, so each is downloaded once.
import { InferenceSession, Tensor, env } from 'onnxruntime-web/wasm'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { Tokenizer } from '@huggingface/tokenizers'
import MODEL_CACHE from './tone-cache.js'

const MODEL = 'https://huggingface.co/Xenova/twitter-roberta-base-sentiment-latest/resolve/f3ec4d0925f90c3ca7ee7814f52d6ee7cf180445'

// Left to itself the runtime looks for this beside the page or on a CDN.
env.wasm.wasmPaths = { wasm }
env.wasm.numThreads = 1

const counted = (response, onProgress) => {
  const total = Number(response.headers.get('content-length'))
  let loaded = 0

  return new Response(response.body.pipeThrough(new TransformStream({
    transform (chunk, controller) {
      loaded += chunk.length
      if (total) onProgress(Math.floor(loaded / total * 100))
      controller.enqueue(chunk)
    }
  })))
}

// Fails where it cannot keep the file, rather than download it at every start.
const kept = async (file, onProgress = () => {}) => {
  const cache = await caches.open(MODEL_CACHE)
  const url = `${MODEL}/${file}`

  if (!await cache.match(url)) {
    const response = await fetch(url)

    if (!response.ok) throw new Error(`${file} answered ${response.status}`)

    await cache.put(url, counted(response, onProgress))
  }

  return cache.match(url)
}

const load = async () => {
  let shown = -1
  const model = await kept('onnx/model_quantized.onnx', (progress) => {
    if (progress !== shown) postMessage({ progress: shown = progress })
  })
  const tokenizer = await kept('tokenizer.json')
  const config = await kept('tokenizer_config.json')

  postMessage({ downloaded: true })

  return {
    session: await InferenceSession.create(await model.arrayBuffer()),
    tokenizer: new Tokenizer(await tokenizer.json(), await config.json())
  }
}

const judge = async ({ session, tokenizer }, title) => {
  const ids = BigInt64Array.from(tokenizer.encode(title).ids.map(BigInt))
  const shape = [1, ids.length]
  const { logits } = await session.run({
    input_ids: new Tensor('int64', ids, shape),
    attention_mask: new Tensor('int64', new BigInt64Array(ids.length).fill(BigInt(1)), shape)
  })
  const [negative, neutral, positive] = [...logits.data].map(Math.exp)

  return (positive - negative) / (negative + neutral + positive)
}

let loading = null
let queue = Promise.resolve()

onmessage = ({ data: title }) => {
  loading = loading || load()
  queue = queue
    .then(() => loading)
    .then((model) => judge(model, title))
    .then((score) => postMessage({ title, score }))
    .catch((e) => postMessage({ failed: `${e.message || e}` }))
}
