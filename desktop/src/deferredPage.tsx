import { use, type ComponentType } from "react";

// A menu and its hover prefetch share a single import. If it has finished while
// the previous page was saving, render the next page without mounting a loader.
export function deferredPage<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let current: ComponentType<Props> | undefined;
  let pending: Promise<ComponentType<Props>> | undefined;
  function prepare() {
    pending ??= load().then(component => {
      current = component;
      return component;
    }, error => {
      pending = undefined;
      throw error;
    });
    return pending;
  }
  function Deferred(props: Props) {
    const Page = current ?? use(prepare());
    return <Page {...props} />;
  }
  return Object.assign(Deferred, { prepare });
}
