# <picture><source media="(prefers-color-scheme: dark)" srcset=".github/kiln-logo-dark.svg"><img src=".github/kiln-logo.svg" alt="" height="40" align="center"></picture> kiln-ui

UI for the ESPHome based Kiln controller:
https://github.com/kiln-controller/esphome-kiln-api

See the above repository for the getting started with this.

## Demo

[https://kiln-controller.s3.eu-central-1.amazonaws.com/demo/index.html](https://kiln-controller.s3.eu-central-1.amazonaws.com/demo/index.html)

The demo has a simulated kiln that runs in the browser, 120 times faster than a real one. Add
`?speed=10` before the `#` to change that.

To test the UI locally without a kiln:

```shell
npm run dev:demo
```
