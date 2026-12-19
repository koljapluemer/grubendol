/** Everything in data/, put together by tools/plugin.ts. */
declare module 'virtual:graph-data' {
  const data: import('./model.ts').Data
  export default data
}
