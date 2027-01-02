export const element = (id: string) => document.getElementById(id)!
export const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!

export function text(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value
}
