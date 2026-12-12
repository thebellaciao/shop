import React, { useEffect, useState } from 'react';
import { Copy, Plus, Trash2, Upload, X } from 'lucide-react';
import type { Category, Product, ProductExtra, ProductSize } from '../../types';
import { formatPKR } from '../../utils/format';

export const AdminMenu: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Category Form
  const [catName, setCatName] = useState('');
  const [catOrder, setCatOrder] = useState('1');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);

  // Product Editor Modal
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);

  const loadMenu = async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/admin/menu');
      const d = await r.json();
      if (r.ok) {
        setCategories(d.categories);
        setProducts(d.products);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMenu();
  }, []);

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const url = editingCatId ? `/api/admin/categories/${editingCatId}` : '/api/admin/categories';
    const method = editingCatId ? 'PATCH' : 'POST';
    const r = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({
        name: catName,
        description: '',
        display_order: Number(catOrder) || 0,
        active: true,
      }),
    });
    const d = await r.json();
    if (!r.ok) {
      setError(d.error || 'Could not save category.');
      return;
    }
    setCatName('');
    setCatOrder('1');
    setEditingCatId(null);
    await loadMenu();
  };

  const handleDeleteCategory = async (id: number) => {
    setError('');
    const r = await fetch(`/api/admin/categories/${id}`, {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
    });
    const d = await r.json();
    if (!r.ok) {
      setError(d.error || 'Unable to delete category.');
      return;
    }
    await loadMenu();
  };

  const openNewProduct = () => {
    setEditingProduct({
      category_id: categories[0]?.id || 1,
      name: '',
      description: '',
      image_url: '',
      base_price: 599,
      promo_price: null,
      sizes: [
        { name: 'Small', short: 'S', price: 599 },
        { name: 'Medium', short: 'M', price: 999 },
        { name: 'Large', short: 'L', price: 1399 },
        { name: 'Family', short: 'F', price: 1799 },
      ],
      extras: [{ name: 'Extra Cheese', price: 150 }],
      available: true,
      featured: false,
      is_sample: false,
      prep_notes: '',
      display_order: products.length + 1,
    });
  };

  const handleUploadImage = async (file: File) => {
    setUploadingImg(true);
    setError('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const r = await fetch('/api/admin/upload-media', {
        method: 'POST',
        headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
        body: fd,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Upload failed.');
      setEditingProduct((prev) => (prev ? { ...prev, image_url: d.url } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setError('');

    const isEdit = Boolean(editingProduct.id);
    const url = isEdit ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products';
    const method = isEdit ? 'PATCH' : 'POST';

    const r = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({
        category_id: Number(editingProduct.category_id),
        name: editingProduct.name || '',
        description: editingProduct.description || '',
        image_url: editingProduct.image_url || '',
        base_price: Math.round(Number(editingProduct.base_price) || 0),
        promo_price:
          editingProduct.promo_price !== null &&
          editingProduct.promo_price !== undefined &&
          Number(editingProduct.promo_price) > 0
            ? Math.round(Number(editingProduct.promo_price))
            : null,
        sizes: editingProduct.sizes || [],
        extras: editingProduct.extras || [],
        available: Boolean(editingProduct.available),
        featured: Boolean(editingProduct.featured),
        is_sample: Boolean(editingProduct.is_sample),
        prep_notes: editingProduct.prep_notes || '',
        display_order: Math.round(Number(editingProduct.display_order) || 0),
      }),
    });

    const d = await r.json();
    if (!r.ok) {
      setError(d.error || 'Failed to save product.');
      return;
    }
    setEditingProduct(null);
    await loadMenu();
  };

  const handleDuplicate = async (id: number) => {
    await fetch(`/api/admin/products/${id}/duplicate`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
    });
    await loadMenu();
  };

  const handleDeleteProduct = async (id: number) => {
    await fetch(`/api/admin/products/${id}`, {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
    });
    await loadMenu();
  };

  const toggleAvailability = async (p: Product) => {
    await fetch(`/api/admin/products/${p.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({ ...p, available: !p.available }),
    });
    await loadMenu();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-extrabold text-3xl text-[#141416]">
            Menu & Categories
          </h2>
          <p className="text-sm text-neutral-500">
            Manage menu categories, food photography, size pricing (S/M/L/F), add-ons, and sample flags.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewProduct}
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#C8102E] hover:bg-[#A60D25] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Product</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
          {error}
        </div>
      )}

      {/* Category Manager */}
      <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4">
        <h3 className="font-bold text-base text-[#141416]">Menu Categories</h3>
        <form onSubmit={handleSaveCategory} className="flex flex-wrap gap-2.5">
          <input
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Category name (e.g. Classic Pizza)"
            className="flex-1 min-w-[200px] h-10 px-3 rounded-lg border border-black/15 text-sm"
          />
          <input
            type="number"
            value={catOrder}
            onChange={(e) => setCatOrder(e.target.value)}
            placeholder="Order"
            className="w-24 h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
          />
          <button
            type="submit"
            className="h-10 px-4 rounded-lg bg-[#141416] text-white text-xs font-semibold cursor-pointer"
          >
            {editingCatId ? 'Update Category' : 'Add Category'}
          </button>
          {editingCatId && (
            <button
              type="button"
              onClick={() => {
                setEditingCatId(null);
                setCatName('');
              }}
              className="h-10 px-3 rounded-lg border border-black/15 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          )}
        </form>

        <div className="flex flex-wrap gap-2 pt-1">
          {categories.map((c) => (
            <div
              key={c.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-neutral-100 text-xs font-semibold text-[#141416]"
            >
              <span className="font-mono text-neutral-400">#{c.display_order}</span>
              <span>{c.name}</span>
              <button
                type="button"
                onClick={() => {
                  setEditingCatId(c.id);
                  setCatName(c.name);
                  setCatOrder(String(c.display_order));
                }}
                className="text-neutral-500 hover:text-[#C8102E] cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCategory(c.id)}
                aria-label={`Delete category ${c.name}`}
                className="text-neutral-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white border border-black/8 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-neutral-50 text-xs text-neutral-500 border-b border-black/8">
              <tr>
                <th className="py-3 px-4 font-semibold">Product</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Prices (PKR)</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-neutral-400">
                    Loading menu...
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const cat = categories.find((c) => c.id === p.category_id);
                  return (
                    <tr key={p.id} className="hover:bg-neutral-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {p.image_url && (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="w-11 h-11 rounded-lg object-cover bg-neutral-100 shrink-0"
                            />
                          )}
                          <div>
                            <p className="font-semibold text-[#141416]">{p.name}</p>
                            <p className="text-xs text-neutral-500">
                              {p.is_sample ? 'Sample entry · ' : ''}
                              {p.featured ? 'Featured' : 'Standard'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-neutral-600">{cat?.name || '-'}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs">
                        {p.sizes.length > 0
                          ? p.sizes.map((s) => `${s.short || s.name}: ${s.price}`).join(' · ')
                          : formatPKR(p.promo_price || p.base_price)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => toggleAvailability(p)}
                          className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                            p.available
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-neutral-200 text-neutral-600'
                          }`}
                        >
                          {p.available ? 'Available' : 'Unavailable'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingProduct(p)}
                          className="px-2.5 h-8 rounded border border-black/12 text-xs font-semibold hover:bg-neutral-100 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(p.id)}
                          aria-label={`Duplicate ${p.name}`}
                          className="px-2 h-8 rounded border border-black/12 text-xs hover:bg-neutral-100 inline-flex items-center cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          aria-label={`Delete ${p.name}`}
                          className="px-2 h-8 rounded border border-black/12 text-red-600 hover:bg-red-50 inline-flex items-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Editor Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl max-h-[92vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <h3 className="font-display font-extrabold text-2xl">
                {editingProduct.id ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="w-9 h-9 rounded-lg hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={editingProduct.name || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, name: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={editingProduct.category_id || ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        category_id: Number(e.target.value),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingProduct.description || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  className="w-full p-3 rounded-lg border border-black/15 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Base Price (PKR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editingProduct.base_price ?? 0}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        base_price: Number(e.target.value),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Promo Price (Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.promo_price ?? ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        promo_price: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.display_order ?? 0}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        display_order: Number(e.target.value),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Photo Upload */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Product Photo (JPG, PNG, WEBP)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={editingProduct.image_url || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, image_url: e.target.value })
                    }
                    placeholder="/uploads/..."
                    className="flex-1 h-10 px-3 rounded-lg border border-black/15 text-xs font-mono"
                  />
                  <label className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-[#141416] text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImg ? 'Uploading...' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadImage(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Sizes Editor */}
              <div className="border border-black/10 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-700">
                    Size Options (e.g. Small / Medium / Large / Family)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingProduct({
                        ...editingProduct,
                        sizes: [
                          ...(editingProduct.sizes || []),
                          { name: 'Size', short: 'S', price: 599 },
                        ],
                      })
                    }
                    className="text-xs font-semibold text-[#C8102E] cursor-pointer"
                  >
                    + Add Size
                  </button>
                </div>
                {(editingProduct.sizes || []).map((sz: ProductSize, idx: number) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <input
                      type="text"
                      value={sz.name}
                      onChange={(e) => {
                        const next = [...(editingProduct.sizes || [])];
                        next[idx] = { ...sz, name: e.target.value };
                        setEditingProduct({ ...editingProduct, sizes: next });
                      }}
                      placeholder="Name"
                      className="flex-1 h-9 px-2.5 rounded border border-black/15 text-xs"
                    />
                    <input
                      type="text"
                      value={sz.short || ''}
                      onChange={(e) => {
                        const next = [...(editingProduct.sizes || [])];
                        next[idx] = { ...sz, short: e.target.value };
                        setEditingProduct({ ...editingProduct, sizes: next });
                      }}
                      placeholder="Short"
                      className="w-16 h-9 px-2.5 rounded border border-black/15 text-xs"
                    />
                    <input
                      type="number"
                      value={sz.price}
                      onChange={(e) => {
                        const next = [...(editingProduct.sizes || [])];
                        next[idx] = { ...sz, price: Number(e.target.value) };
                        setEditingProduct({ ...editingProduct, sizes: next });
                      }}
                      placeholder="PKR"
                      className="w-24 h-9 px-2.5 rounded border border-black/15 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = (editingProduct.sizes || []).filter((_, i) => i !== idx);
                        setEditingProduct({ ...editingProduct, sizes: next });
                      }}
                      className="text-neutral-400 hover:text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Extras Editor */}
              <div className="border border-black/10 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-700">
                    Optional Toppings / Add-ons
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingProduct({
                        ...editingProduct,
                        extras: [
                          ...(editingProduct.extras || []),
                          { name: 'Extra Dip', price: 100 },
                        ],
                      })
                    }
                    className="text-xs font-semibold text-[#C8102E] cursor-pointer"
                  >
                    + Add Extra
                  </button>
                </div>
                {(editingProduct.extras || []).map((ex: ProductExtra, idx: number) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <input
                      type="text"
                      value={ex.name}
                      onChange={(e) => {
                        const next = [...(editingProduct.extras || [])];
                        next[idx] = { ...ex, name: e.target.value };
                        setEditingProduct({ ...editingProduct, extras: next });
                      }}
                      placeholder="Topping / Add-on name"
                      className="flex-1 h-9 px-2.5 rounded border border-black/15 text-xs"
                    />
                    <input
                      type="number"
                      value={ex.price}
                      onChange={(e) => {
                        const next = [...(editingProduct.extras || [])];
                        next[idx] = { ...ex, price: Number(e.target.value) };
                        setEditingProduct({ ...editingProduct, extras: next });
                      }}
                      placeholder="PKR"
                      className="w-24 h-9 px-2.5 rounded border border-black/15 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = (editingProduct.extras || []).filter((_, i) => i !== idx);
                        setEditingProduct({ ...editingProduct, extras: next });
                      }}
                      className="text-neutral-400 hover:text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-xs font-semibold text-neutral-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.available)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, available: e.target.checked })
                    }
                    className="accent-[#C8102E]"
                  />
                  <span>Available for Ordering</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.featured)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, featured: e.target.checked })
                    }
                    className="accent-[#C8102E]"
                  />
                  <span>Featured on Homepage</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.is_sample)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, is_sample: e.target.checked })
                    }
                    className="accent-[#C8102E]"
                  />
                  <span>Mark as Sample Price</span>
                </label>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-black/10">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 h-10 rounded-xl border border-black/15 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 h-10 rounded-xl bg-[#C8102E] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
