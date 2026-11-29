-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CatalogueItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "standardName" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL,
    "subcategory" TEXT NOT NULL DEFAULT '',
    "classification" TEXT NOT NULL DEFAULT 'unclassified',
    "sensitivity" TEXT NOT NULL DEFAULT 'No',
    "unit" TEXT NOT NULL,
    "costCents" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_CatalogueItem" ("category", "costCents", "createdAt", "id", "name", "sku", "slug", "sortOrder", "unit", "updatedAt") SELECT "category", "costCents", "createdAt", "id", "name", "sku", "slug", "sortOrder", "unit", "updatedAt" FROM "CatalogueItem";
DROP TABLE "CatalogueItem";
ALTER TABLE "new_CatalogueItem" RENAME TO "CatalogueItem";
CREATE UNIQUE INDEX "CatalogueItem_slug_key" ON "CatalogueItem"("slug");
CREATE UNIQUE INDEX "CatalogueItem_sku_key" ON "CatalogueItem"("sku");
CREATE INDEX "CatalogueItem_category_idx" ON "CatalogueItem"("category");
CREATE INDEX "CatalogueItem_name_idx" ON "CatalogueItem"("name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
