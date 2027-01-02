// A single grey pixel, stored like the normal maps.
const pixel = 'data:image/avif;base64,' +
  'AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUEAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAA' +
  'AAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAEgAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNv' +
  'AAAAFGlzcGUAAAAAAAAAAQAAAAEAAAAQcGl4aQAAAAADCgoKAAAADGF2MUOBIEAAAAAAE2NvbHJuY2x4AAEADQAAgAAAABdpcG1hAAAAAAAAAAEAAQQBAo' +
  'MEAAAAGm1kYXQSAAoEOAAOaTIIGAAAAEBABMA='

// Browsers from before 2023 or 2024 lack AVIF images or streams for gzip.
export async function readsAssets() {
  const image = new Image()
  image.src = pixel
  return 'DecompressionStream' in window && image.decode().then(() => true, () => false)
}
