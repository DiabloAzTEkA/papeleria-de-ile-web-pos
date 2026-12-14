import type { ProductoCatalogo } from "@/lib/types";

// Imágenes reales de papelería (Unsplash) verificadas para demostración y catálogo
const PRODUCT_IMAGES_BY_BARCODE: Record<string, string> = {
  // Bolígrafo BIC Cristal azul
  "7501000100011": "https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=800&q=80",
  // Lápiz Mirado 2 HB (caja 12 pzas)
  "7501000100028": "https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?auto=format&fit=crop&w=800&q=80",
  // Marcatextos Stabilo amarillo
  "7501000100035": "https://images.unsplash.com/photo-1568205612837-017257d2310a?auto=format&fit=crop&w=800&q=80",
  // Cuaderno profesional cuadro grande 100 h
  "7501000200012": "https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=800&q=80",
  // Cuaderno francés raya 100 h
  "7501000200029": "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80",
  // Papel bond carta (paquete 500 h)
  "7501000300013": "https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=800&q=80",
  // Cartulina blanca 50x65 cm
  "7501000300020": "https://images.unsplash.com/photo-1603484477859-abe6a73f9366?auto=format&fit=crop&w=800&q=80",
  // Acuarelas Pelikan 12 colores
  "7501000400014": "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=800&q=80",
  // Pegamento Resistol blanco 250 g
  "7501000400021": "https://images.unsplash.com/photo-1452860606245-08befc0ff44b?auto=format&fit=crop&w=800&q=80",
  // Folder manila carta (paquete 25)
  "7501000500015": "https://images.unsplash.com/photo-1586281380349-632531db7ed4?auto=format&fit=crop&w=800&q=80",
  // Tijeras escolares punta roma
  "7501000500022": "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=800&q=80",
};

const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  escritura: "https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=800&q=80",
  cuadernos: "https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=800&q=80",
  "papel-y-cartulina": "https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=800&q=80",
  "arte-y-manualidades": "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=800&q=80",
  oficina: "https://images.unsplash.com/photo-1586281380349-632531db7ed4?auto=format&fit=crop&w=800&q=80",
  "mochilas-y-escolar": "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=800&q=80",
};

const DEFAULT_STATIONERY_IMAGE =
  "https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?auto=format&fit=crop&w=800&q=80";

export function getProductImage(
  producto: Pick<ProductoCatalogo, "imagen_url" | "codigo_barras" | "categoria_slug">,
): string {
  if (producto.imagen_url && producto.imagen_url.trim().length > 0) {
    return producto.imagen_url;
  }
  const byBarcode = producto.codigo_barras ? PRODUCT_IMAGES_BY_BARCODE[producto.codigo_barras] : undefined;
  if (byBarcode) return byBarcode;

  const byCategory = producto.categoria_slug ? CATEGORY_FALLBACK_IMAGES[producto.categoria_slug] : undefined;
  if (byCategory) return byCategory;

  return DEFAULT_STATIONERY_IMAGE;
}
