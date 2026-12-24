/** A problem worded for the person using the app, with the HTTP status a route should answer with. */
export class UserError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
