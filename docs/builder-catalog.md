# Workshop reference catalog

The reference catalog is a filtered snapshot of Doc Oliver's [PC Part Dataset](https://github.com/docyx/pc-part-dataset/tree/c52a04ca9465c83997ed335f7767b09a2005dd26/data), distributed under the [MIT license](builder-catalog-license.txt). It includes 455 references covering GPUs, desktop CPUs, motherboards, memory, storage, power supplies, cases and CPU coolers.

PC Flip imports model names and available compatibility fields. It omits source prices and leaves unknown measurements and specifications blank. The small starter catalog separately provides illustrative prices.

To regenerate the reference data, download and extract `data/json.zip` from the pinned source commit, then run `node scripts/import-builder-catalog.mjs /path/to/extracted/json` from the repository root.
