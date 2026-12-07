import { type Context, type ContextManager, ROOT_CONTEXT } from "@opentelemetry/api"
import { AsyncLocalStorage } from "node:async_hooks"

/**
 * An OpenTelemetry context manager on `AsyncLocalStorage` that exposes its storage, so that
 * diagnostics channels can bind it with `bindStore`: postgres.js then runs the body of a
 * transaction with the transaction span as the active span.
 */
export class FdmContextManager implements ContextManager {
  /** The storage that holds the active context. */
  readonly storage = new AsyncLocalStorage<Context>()

  active(): Context {
    return this.storage.getStore() ?? ROOT_CONTEXT
  }

  with<A extends unknown[], F extends (...args: A) => ReturnType<F>>(
    context: Context,
    fn: F,
    thisArg?: ThisParameterType<F>,
    ...args: A
  ): ReturnType<F> {
    const callback = thisArg === undefined ? fn : (fn.bind(thisArg) as F)
    return this.storage.run(context, callback, ...args)
  }

  bind<T>(context: Context, target: T): T {
    if (typeof target !== "function") return target
    const { storage } = this
    const bound = function (this: unknown, ...args: unknown[]) {
      return storage.run(context, () => (target as (...a: unknown[]) => unknown).apply(this, args))
    }
    return bound as T
  }

  enable(): this {
    return this
  }

  disable(): this {
    this.storage.disable()
    return this
  }
}
