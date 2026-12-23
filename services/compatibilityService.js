const addressLabels=require('./addressLabels');
const pricing=require('./pricingService');
function normalizeSpecifications(specifications) {
  if (!specifications) {
    return {};
  }

  if (specifications instanceof Map) {
    return Object.fromEntries(specifications);
  }

  if (
    typeof specifications === 'object' &&
    !Array.isArray(specifications)
  ) {
    return specifications;
  }

  return {};
}

function product(p) {
  return {
    _id: String(p._id),
    id: p.legacyId,
    legacyId: p.legacyId,
    slug: p.slug,
    name: p.name,
    sku:p.sku||'', productCode:p.productCode||'', variationEnabled:p.variationEnabled===true, variants:(p.variationEnabled?(p.variants||[]).filter(v=>v.active!==false).sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0)).map(v=>({variantId:v.variantId,variantCode:v.variantCode||'',sku:v.sku||'',barcode:v.barcode||'',color:v.color||'',size:v.size||'',material:v.material||'',style:v.style||'',price:v.price,oldPrice:v.oldPrice,currency:v.currency||p.currency||'INR',stock:Math.max(0,Number(v.stock||0)-Number(v.reservedStock||0)),minOrderQty:v.minOrderQty||1,maxOrderQty:v.maxOrderQty,active:v.active!==false,sortOrder:v.sortOrder||0,tags:v.tags||[],imageUrl:v.imageUrl||v.images?.find(i=>i.primary)?.url||v.images?.[0]?.url||p.primaryImage?.url||'',images:(v.images||[]).map(i=>i.url).filter(Boolean),mediaOverride:v.mediaOverride===true,productVideos:v.productVideos||[],additionalAttributes:v.additionalAttributes||[]})):[]), category: p.category, subCategory:p.subCategory||'', tags:p.tags||[], shortDescription:p.shortDescription||'', currency:p.currency||'INR', reservedStock:Number(p.reservedStock||0),
    price: p.price,
    oldPrice: p.oldPrice,

    stock: Math.max(
      0,
      Number(p.stock || 0) - Number(p.reservedStock || 0)
    ),

    badge: String(p.badge || '').trim() || 'NEW',

    image: p.primaryImage?.url || '',

    gallery: (p.gallery || [])
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map(image => image.url)
      .filter(Boolean),

    description: p.description || '',
    features: p.features || [],productVideos:p.productVideos||[],

    specs: normalizeSpecifications(p.specifications),

    active: p.active,
    buyNowEnabled: p.buyNowEnabled,
    addToCartEnabled: p.addToCartEnabled,
    minOrderQty: p.minOrderQty,
    maxOrderQty: p.maxOrderQty,
    selfPickupAvailable: p.selfPickupAvailable,
    homeDeliveryAvailable: p.homeDeliveryAvailable,
    codAvailable: p.codAvailable,
    freeShipping: p.freeShipping===true,
    featured: p.featured, pickupLocationIds:(p.pickupLocationIds||[]).map(String), primaryImage:p.primaryImage||{}, galleryDetailed:p.gallery||[], weight:p.weight, dimensions:p.dimensions||{}, taxRate:p.taxRate||0, hsnCode:p.hsnCode||'',taxCode:p.taxCode||''
  };
}

function indiaDateTime(value) {
  if (!value) return { date: '', time: '' };
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(value)).reduce((out, part) => {
    if (part.type !== 'literal') out[part.type] = part.value;
    return out;
  }, {});
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}:${parts.second}` };
}

function order(o) {
  const indiaCreatedAt=indiaDateTime(o.createdAt);
  const addressMeta=addressLabels.get(o.customerSnapshot?.country||o.taxSnapshot?.country);
  const source=o.items||[],needsDerived=!o.moneyVersion&&source.some(x=>Number(x.taxRate)>0&&!Number(x.taxableValue));
  const derived=needsDerived?pricing.calculate(source.map(x=>({p:{price:x.price,taxRate:x.taxRate},q:x.quantity})),o.discount||0,o.shippingCharge||0):null;
  const viewItems=source.map((item,i)=>derived?{...item,lineDiscount:derived.items[i].lineDiscount,taxableValue:derived.items[i].taxableValue,taxAmount:derived.items[i].taxAmount,lineTotal:derived.items[i].lineTotal}:item);
  return {
    name: o.customerSnapshot?.name || '',
    address: o.customerSnapshot?.address || '',
    pincode: o.customerSnapshot?.pincode || '',
    postalLabel:o.customerSnapshot?.postalLabel||addressMeta.postalLabel,
    regionLabel:o.customerSnapshot?.regionLabel||addressMeta.regionLabel,
    cityLabel:o.customerSnapshot?.cityLabel||addressMeta.cityLabel,
    country:o.customerSnapshot?.country||'',
    postalVerification:o.customerSnapshot?.postalVerification||null,
    city: o.customerSnapshot?.city || '',
    state: o.customerSnapshot?.state || '',
    mobile: o.customerSnapshot?.mobile || '',

    order_id: o.orderId,
    giftCardPurchase:o.giftCardPurchase===true, giftCardStatus:o.giftCardStatus||null,
    payment_id: o.paymentId || '',

    items: viewItems.map(item => ({
      orderItemId:String(item._id||''),
      product_id: item.legacyProductId,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      image: item.imageUrl,
      sku: item.sku, variantId:item.variantId||'', variantCode:item.variantCode||'', variantSku:item.variantSku||'', variantBarcode:item.variantBarcode||'', variantColor:item.variantColor||'', variantSize:item.variantSize||'', variantMaterial:item.variantMaterial||'', variantStyle:item.variantStyle||'', variantImageUrl:item.variantImageUrl||'', variantAttributes:item.variantAttributes||[], productCode:item.productCode, hsnCode:item.hsnCode,
      lineSubtotal:item.lineSubtotal, lineDiscount:item.lineDiscount||0, taxableValue:item.taxableValue||0, taxRate:item.taxRate||0, taxAmount:item.taxAmount||0, lineTotal:item.lineTotal||item.lineSubtotal
    })),

    subtotal: o.subtotal,
    discount: o.discount,
    coupon: o.couponCode || '',
    shippingCharge:o.shippingCharge||0, taxAmount:derived?derived.taxAmount:(o.taxAmount||0), currency:o.currency||'INR',moneyVersion:o.moneyVersion,grandTotalMinor:o.grandTotalMinor,fxSnapshot:o.fxSnapshot,taxSnapshot:o.taxSnapshot,baseCurrency:o.baseCurrency,baseAmountMinor:o.baseAmountMinor,refundedMinor:o.refundedMinor, paymentMethod:o.paymentMethod||'razorpay', paymentStatus:o.paymentStatus, invoiceAvailable:!o.giftCardPurchase&&o.deliveryMode!=='digital'&&!!o.invoiceId, invoiceId:o.invoiceId||null, deliveryMode:o.deliveryMode, pickupSnapshot:o.pickupSnapshot||null, customerVisibleNote:o.customerVisibleNote||'', adminNote:o.adminNote||'', amount: o.grandTotal,

    date: indiaCreatedAt.date,

    time: indiaCreatedAt.time,

    created_at: o.createdAt,
    current_status: o.orderStatus,

    feedback: o.feedback || 'NA',
    feedback_timestamp: o.feedbackTimestamp || 'NA',
    review_text: o.reviewText || 'NA',

    tracking_details: o.trackingDetails || 'NA',
    tracking_history: o.trackingHistory || [],
    latest_update: (o.trackingHistory && o.trackingHistory.length) ? o.trackingHistory[o.trackingHistory.length - 1] : null,
    readyForPickupAt:o.readyForPickupAt||null, handoverAt:o.handoverAt||null, handoverAmountCollected:Number(o.handoverAmountCollected||0), handoverAdjustment:Number(o.handoverAdjustment||0), handoverAdjustmentReason:o.handoverAdjustmentReason||'', handoverAdminNote:o.handoverAdminNote||'', codCollected:Boolean(o.codCollected), deliveredAt:o.deliveredAt||null, refundAmount:Number(o.refundAmount||0), refundReason:o.refundReason||''
  };
}

module.exports = {
  product,
  order
};
