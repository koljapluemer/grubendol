// What people's ratings of a record amount to.

export const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
/** Whether most of what people say is against it. Nobody having said anything isn't. */
export const isRejected = (values: number[]) => values.length > 0 && average(values) < 0.5
