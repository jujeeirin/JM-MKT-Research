import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  brands,
  inventory,
  priceHistory,
  priceRecords,
  products,
  suppliers,
  users,
  type UserRole,
} from './src/db/schema.ts';
import {
  approvePriceListImportInDb,
  getWorkspaceState,
  logAudit,
  updateInventoryInDb,
} from './src/db/repository.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  calculatePriceDiff,
  computeAvailableQuantity,
  normalizeOrderCode,
} from './src/utils/pimLogic.ts';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

// Public health check only
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Authenticated user session & role
app.get('/api/me', requireAuth, (req: AuthRequest, res) => {
  res.json({
    uid: req.user!.uid,
    email: req.userEmail,
    displayName: req.user!.name ?? req.userEmail,
    role: req.userRole,
  });
});

// Full workspace read (protected by Firebase ID token)
app.get('/api/workspace', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const state = await getWorkspaceState();
    res.json(state);
  } catch (error) {
    console.error('GET /api/workspace failed:', error);
    res.status(500).json({ error: 'Failed to load workspace data.' });
  }
});

// Create Product (ADMIN / MARKETING)
app.post(
  '/api/products',
  requireAuth,
  requireRole('ADMIN', 'MARKETING'),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const orderCode = normalizeOrderCode(b.orderCode);
      const productName = String(b.productName ?? '').trim();
      const brandId = Number(b.brandId);
      const supplierId = b.supplierId ? Number(b.supplierId) : null;
      const category = String(b.category ?? '').trim();

      if (!orderCode || !productName || !Number.isFinite(brandId) || !category) {
        res.status(400).json({ error: 'Order Code, Product Name, Brand, and Category are required.' });
        return;
      }

      const [brandRow] = await db.select().from(brands).where(eq(brands.id, brandId)).limit(1);
      if (!brandRow) {
        res.status(400).json({ error: 'Selected brand does not exist.' });
        return;
      }

      const productCode =
        String(b.productCode ?? '').trim() ||
        `JMV-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`;

      const [created] = await db
        .insert(products)
        .values({
          productCode,
          brandId,
          supplierId,
          productName,
          series: String(b.series ?? ''),
          model: String(b.model ?? ''),
          orderCode,
          category,
          subcategory: String(b.subcategory ?? ''),
          description: String(b.description ?? ''),
          specifications: typeof b.specifications === 'object' && b.specifications ? b.specifications : {},
          interfaceType: String(b.interfaceType ?? ''),
          spectrum: String(b.spectrum ?? ''),
          note: String(b.note ?? ''),
          status: String(b.status ?? 'Active'),
          supplierProductCode: String(b.supplierProductCode ?? orderCode),
          countryOfOrigin: String(b.countryOfOrigin ?? ''),
          supplierReference: String(b.supplierReference ?? ''),
          datasheetUrl: String(b.datasheetUrl ?? ''),
          imageUrl: String(b.imageUrl ?? ''),
          customFieldValues:
            typeof b.customFieldValues === 'object' && b.customFieldValues ? b.customFieldValues : {},
          isArchived: false,
        })
        .returning();

      const stockQty = Number(b.stockQuantity ?? 0);
      const reservedQty = Number(b.reservedQuantity ?? 0);
      await db.insert(inventory).values({
        productId: created.id,
        orderCode,
        warehouse: String(b.warehouse ?? 'Singapore Main Warehouse'),
        stockQuantity: Math.max(0, Math.floor(stockQty)),
        reservedQuantity: Math.max(0, Math.floor(reservedQty)),
        availableQuantity: computeAvailableQuantity(stockQty, reservedQty),
        status: String(b.stockStatus ?? 'Need to Check'),
        lastStockUpdate: new Date().toISOString().slice(0, 10),
        stockSource: 'Product Creation',
        remarks: String(b.stockRemarks ?? ''),
      });

      const effectiveDate = String(b.effectiveDate ?? new Date().toISOString().slice(0, 10));
      const supForPrice = supplierId ?? brandRow.supplierId;
      if (supForPrice) {
        const currencies: ['EUR' | 'USD' | 'CNY', unknown][] = [
          ['EUR', b.priceEUR],
          ['USD', b.priceUSD],
          ['CNY', b.priceCNY],
        ];
        for (const [curr, raw] of currencies) {
          if (raw === null || raw === undefined || raw === '') continue;
          const num = Number(raw);
          if (!Number.isFinite(num) || num < 0) continue;
          await db.insert(priceRecords).values({
            productId: created.id,
            supplierId: supForPrice,
            currency: curr,
            listPrice: String(num),
            previousPrice: null,
            effectiveDate,
            sourceFileName: 'Manual Entry',
            isLatest: true,
          });
          await db.insert(priceHistory).values({
            productId: created.id,
            orderCode,
            brandName: brandRow.name,
            supplierName: '',
            currency: curr,
            previousPrice: null,
            newPrice: String(num),
            priceDifference: null,
            percentChange: null,
            changeType: 'New Product',
            previousEffectiveDate: '',
            newEffectiveDate: effectiveDate,
            sourcePriceList: 'Manual Entry',
            approvedByEmail: req.userEmail ?? '',
          });
        }
      }

      await logAudit({
        action: 'Product Created',
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'VIEWER',
        entityType: 'product',
        entityId: String(created.id),
        relatedProductCode: orderCode,
        relatedProductName: productName,
        newValue: `${brandRow.name} / ${category}`,
        details: 'Created new product in Product Master.',
      });

      res.status(201).json({ id: created.id });
    } catch (error) {
      console.error('POST /api/products failed:', error);
      res.status(500).json({ error: 'Failed to create product.' });
    }
  },
);

// Update Product (ADMIN / MARKETING)
app.put(
  '/api/products/:id',
  requireAuth,
  requireRole('ADMIN', 'MARKETING'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }

      const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const b = req.body ?? {};
      const orderCode = normalizeOrderCode(b.orderCode ?? existing.orderCode);
      const productName = String(b.productName ?? existing.productName).trim();

      await db
        .update(products)
        .set({
          brandId: b.brandId ? Number(b.brandId) : existing.brandId,
          supplierId: b.supplierId ? Number(b.supplierId) : existing.supplierId,
          productName,
          series: b.series !== undefined ? String(b.series) : existing.series,
          model: b.model !== undefined ? String(b.model) : existing.model,
          orderCode,
          category: b.category !== undefined ? String(b.category) : existing.category,
          subcategory: b.subcategory !== undefined ? String(b.subcategory) : existing.subcategory,
          description: b.description !== undefined ? String(b.description) : existing.description,
          specifications:
            typeof b.specifications === 'object' && b.specifications
              ? b.specifications
              : existing.specifications,
          interfaceType:
            b.interfaceType !== undefined ? String(b.interfaceType) : existing.interfaceType,
          spectrum: b.spectrum !== undefined ? String(b.spectrum) : existing.spectrum,
          note: b.note !== undefined ? String(b.note) : existing.note,
          status: b.status !== undefined ? String(b.status) : existing.status,
          supplierProductCode:
            b.supplierProductCode !== undefined
              ? String(b.supplierProductCode)
              : existing.supplierProductCode,
          countryOfOrigin:
            b.countryOfOrigin !== undefined ? String(b.countryOfOrigin) : existing.countryOfOrigin,
          supplierReference:
            b.supplierReference !== undefined
              ? String(b.supplierReference)
              : existing.supplierReference,
          datasheetUrl:
            b.datasheetUrl !== undefined ? String(b.datasheetUrl) : existing.datasheetUrl,
          imageUrl: b.imageUrl !== undefined ? String(b.imageUrl) : existing.imageUrl,
          customFieldValues:
            typeof b.customFieldValues === 'object' && b.customFieldValues
              ? b.customFieldValues
              : existing.customFieldValues,
          isArchived: b.isArchived !== undefined ? Boolean(b.isArchived) : existing.isArchived,
          updatedAt: new Date(),
        })
        .where(eq(products.id, id));

      // Optionally update individual currency prices while preserving history
      if (b.prices && typeof b.prices === 'object') {
        const [brandRow] = await db
          .select()
          .from(brands)
          .where(eq(brands.id, Number(b.brandId ?? existing.brandId)))
          .limit(1);
        const supId = Number(b.supplierId ?? existing.supplierId ?? brandRow?.supplierId ?? 1);
        const supRow = (
          await db.select().from(suppliers).where(eq(suppliers.id, supId)).limit(1)
        )[0];

        for (const curr of ['EUR', 'USD', 'CNY'] as const) {
          const val = b.prices[curr];
          if (val === undefined || val === null || val === '') continue;
          const nextNum = Number(val);
          if (!Number.isFinite(nextNum) || nextNum < 0) continue;

          const latestRows = await db
            .select()
            .from(priceRecords)
            .where(eq(priceRecords.productId, id));
          const latestCurr = latestRows.find((r) => r.currency === curr && r.isLatest);
          const prevNum = latestCurr?.listPrice ? Number(latestCurr.listPrice) : null;
          if (prevNum !== null && Math.abs(prevNum - nextNum) < 0.005) continue;

          if (latestCurr) {
            await db
              .update(priceRecords)
              .set({ isLatest: false, updatedAt: new Date() })
              .where(eq(priceRecords.id, latestCurr.id));
          }
          const effectiveDate = new Date().toISOString().slice(0, 10);
          await db.insert(priceRecords).values({
            productId: id,
            supplierId: supId,
            currency: curr,
            listPrice: String(nextNum),
            previousPrice: prevNum !== null ? String(prevNum) : null,
            effectiveDate,
            sourceFileName: 'Manual Edit',
            isLatest: true,
          });
          const diff = calculatePriceDiff(prevNum, nextNum);
          await db.insert(priceHistory).values({
            productId: id,
            orderCode,
            brandName: brandRow?.name ?? '',
            supplierName: supRow?.name ?? '',
            currency: curr,
            previousPrice: prevNum !== null ? String(prevNum) : null,
            newPrice: String(nextNum),
            priceDifference: diff.priceDifference !== null ? String(diff.priceDifference) : null,
            percentChange: diff.percentChange !== null ? String(diff.percentChange) : null,
            changeType: diff.changeType,
            previousEffectiveDate: latestCurr?.effectiveDate ?? '',
            newEffectiveDate: effectiveDate,
            sourcePriceList: 'Manual Edit',
            approvedByEmail: req.userEmail ?? '',
          });
        }
      }

      await logAudit({
        action: b.isArchived && !existing.isArchived ? 'Product Archived' : 'Product Updated',
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'VIEWER',
        entityType: 'product',
        entityId: String(id),
        relatedProductCode: orderCode,
        relatedProductName: productName,
        previousValue: existing.orderCode,
        newValue: orderCode,
        details: b.isArchived && !existing.isArchived ? 'Archived product record.' : 'Updated product metadata.',
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('PUT /api/products/:id failed:', error);
      res.status(500).json({ error: 'Failed to update product.' });
    }
  },
);

// Delete Product (ADMIN only)
app.delete(
  '/api/products/:id',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      await db.delete(products).where(eq(products.id, id));
      await logAudit({
        action: 'Product Deleted',
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'ADMIN',
        entityType: 'product',
        entityId: String(id),
        relatedProductCode: existing.orderCode,
        relatedProductName: existing.productName,
        previousValue: existing.orderCode,
        newValue: 'Deleted',
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('DELETE /api/products/:id failed:', error);
      res.status(500).json({ error: 'Failed to delete product.' });
    }
  },
);

// Update Inventory independently (ADMIN / MARKETING)
app.put(
  '/api/inventory/:productId',
  requireAuth,
  requireRole('ADMIN', 'MARKETING'),
  async (req: AuthRequest, res) => {
    try {
      const productId = Number(req.params.productId);
      if (!Number.isFinite(productId)) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      await updateInventoryInDb(
        productId,
        {
          warehouse: String(req.body?.warehouse ?? 'Singapore Main Warehouse'),
          stockQuantity: Number(req.body?.stockQuantity ?? 0),
          reservedQuantity: Number(req.body?.reservedQuantity ?? 0),
          status: String(req.body?.status ?? 'Need to Check'),
          stockSource: String(req.body?.stockSource ?? 'Manual Update'),
          remarks: String(req.body?.remarks ?? ''),
        },
        req.userEmail ?? '',
        req.userRole ?? 'VIEWER',
      );
      res.json({ ok: true });
    } catch (error) {
      console.error('PUT /api/inventory/:productId failed:', error);
      res.status(500).json({ error: 'Failed to update inventory.' });
    }
  },
);

// Brand CRUD
app.post(
  '/api/brands',
  requireAuth,
  requireRole('ADMIN', 'MARKETING'),
  async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      if (!name) {
        res.status(400).json({ error: 'Brand name is required.' });
        return;
      }
      const [created] = await db
        .insert(brands)
        .values({
          name,
          supplierId: req.body?.supplierId ? Number(req.body.supplierId) : null,
          logoUrl: String(req.body?.logoUrl ?? ''),
          categories: Array.isArray(req.body?.categories) ? req.body.categories : [],
          customFields: Array.isArray(req.body?.customFields) ? req.body.customFields : [],
          description: String(req.body?.description ?? ''),
        })
        .returning();
      await logAudit({
        action: 'Brand Created',
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'VIEWER',
        entityType: 'brand',
        entityId: String(created.id),
        newValue: name,
      });
      res.status(201).json(created);
    } catch (error) {
      console.error('POST /api/brands failed:', error);
      res.status(500).json({ error: 'Failed to create brand.' });
    }
  },
);

app.put(
  '/api/brands/:id',
  requireAuth,
  requireRole('ADMIN', 'MARKETING'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(brands).where(eq(brands.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Brand not found.' });
        return;
      }
      await db
        .update(brands)
        .set({
          name: String(req.body?.name ?? existing.name).trim(),
          supplierId: req.body?.supplierId ? Number(req.body.supplierId) : existing.supplierId,
          categories: Array.isArray(req.body?.categories) ? req.body.categories : existing.categories,
          customFields: Array.isArray(req.body?.customFields)
            ? req.body.customFields
            : existing.customFields,
          description:
            req.body?.description !== undefined ? String(req.body.description) : existing.description,
          updatedAt: new Date(),
        })
        .where(eq(brands.id, id));
      await logAudit({
        action: 'Brand Updated',
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'VIEWER',
        entityType: 'brand',
        entityId: String(id),
        previousValue: existing.name,
        newValue: String(req.body?.name ?? existing.name),
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('PUT /api/brands/:id failed:', error);
      res.status(500).json({ error: 'Failed to update brand.' });
    }
  },
);

// Supplier CRUD
app.post(
  '/api/suppliers',
  requireAuth,
  requireRole('ADMIN', 'MARKETING'),
  async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      if (!name) {
        res.status(400).json({ error: 'Supplier name is required.' });
        return;
      }
      const [created] = await db
        .insert(suppliers)
        .values({
          name,
          code: String(req.body?.code ?? ''),
          country: String(req.body?.country ?? ''),
          contactName: String(req.body?.contactName ?? ''),
          contactEmail: String(req.body?.contactEmail ?? ''),
          website: String(req.body?.website ?? ''),
          notes: String(req.body?.notes ?? ''),
        })
        .returning();
      await logAudit({
        action: 'Supplier Created',
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'VIEWER',
        entityType: 'supplier',
        entityId: String(created.id),
        newValue: name,
      });
      res.status(201).json(created);
    } catch (error) {
      console.error('POST /api/suppliers failed:', error);
      res.status(500).json({ error: 'Failed to create supplier.' });
    }
  },
);

app.put(
  '/api/suppliers/:id',
  requireAuth,
  requireRole('ADMIN', 'MARKETING'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Supplier not found.' });
        return;
      }
      await db
        .update(suppliers)
        .set({
          name: String(req.body?.name ?? existing.name).trim(),
          code: req.body?.code !== undefined ? String(req.body.code) : existing.code,
          country: req.body?.country !== undefined ? String(req.body.country) : existing.country,
          contactName:
            req.body?.contactName !== undefined ? String(req.body.contactName) : existing.contactName,
          contactEmail:
            req.body?.contactEmail !== undefined
              ? String(req.body.contactEmail)
              : existing.contactEmail,
          website: req.body?.website !== undefined ? String(req.body.website) : existing.website,
          notes: req.body?.notes !== undefined ? String(req.body.notes) : existing.notes,
          updatedAt: new Date(),
        })
        .where(eq(suppliers.id, id));
      await logAudit({
        action: 'Supplier Updated',
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'VIEWER',
        entityType: 'supplier',
        entityId: String(id),
        previousValue: existing.name,
        newValue: String(req.body?.name ?? existing.name),
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('PUT /api/suppliers/:id failed:', error);
      res.status(500).json({ error: 'Failed to update supplier.' });
    }
  },
);

// Approve Supplier Price List Import (ADMIN / MARKETING)
app.post(
  '/api/price-lists/approve',
  requireAuth,
  requireRole('ADMIN', 'MARKETING'),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const result = await approvePriceListImportInDb({
        brandId: Number(b.brandId),
        supplierId: Number(b.supplierId),
        fileName: String(b.fileName ?? 'uploaded_price_list.xlsx'),
        fileType: b.fileType === 'csv' || b.fileType === 'pdf' ? b.fileType : 'xlsx',
        fileSize: Number(b.fileSize ?? 0),
        effectiveDate: String(b.effectiveDate ?? new Date().toISOString().slice(0, 10)),
        notes: String(b.notes ?? ''),
        approvedItems: Array.isArray(b.approvedItems) ? b.approvedItems : [],
        totalRows: Number(b.totalRows ?? 0),
        flaggedCount: Number(b.flaggedCount ?? 0),
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'VIEWER',
        userUid: req.user!.uid,
      });
      res.status(201).json(result);
    } catch (error) {
      console.error('POST /api/price-lists/approve failed:', error);
      res.status(500).json({ error: 'Failed to apply approved price list updates.' });
    }
  },
);

// Record Export Audit Log
app.post('/api/audit/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    await logAudit({
      action: 'Excel Exported',
      userEmail: req.userEmail ?? '',
      userRole: req.userRole ?? 'VIEWER',
      entityType: 'export',
      sourceFile: String(req.body?.fileName ?? 'export.xlsx'),
      details: String(req.body?.details ?? ''),
    });
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/audit/export failed:', error);
    res.status(500).json({ error: 'Failed to log export.' });
  }
});

// Update user role (ADMIN only)
app.put(
  '/api/users/:id/role',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const role = String(req.body?.role ?? '') as UserRole;
      if (!['ADMIN', 'MARKETING', 'SALES', 'VIEWER'].includes(role)) {
        res.status(400).json({ error: 'Invalid role.' });
        return;
      }
      const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      await db.update(users).set({ role, updatedAt: new Date() }).where(eq(users.id, id));
      await logAudit({
        action: 'Role Updated',
        userEmail: req.userEmail ?? '',
        userRole: req.userRole ?? 'ADMIN',
        entityType: 'user',
        entityId: String(id),
        previousValue: `${existing.email}: ${existing.role}`,
        newValue: `${existing.email}: ${role}`,
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('PUT /api/users/:id/role failed:', error);
      res.status(500).json({ error: 'Failed to update user role.' });
    }
  },
);

const PORT = 3000;

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JM Vistec Product & Price Database listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
