export function fmtMoney(n: number): string {
  const fixed = n.toFixed(2).replace(/0$/, '')
  const parts = fixed.split('.')
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return parts.join('.')
}

export const shopLabel = (name: string) =>
  name.endsWith('鸡架店') ? name : name.endsWith('鸡架') ? name + '店' : name + '鸡架店'
