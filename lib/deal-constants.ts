// Этапы воронки больше не фиксированный список — настраиваются компанией
// (модель PipelineStage), загружаются через /api/stages.
//
// Списки причин/способов ниже раньше были статическими константами — стали
// функциями от t(), чтобы работать на обоих языках интерфейса (компонент сам
// вызывает lossReasons(t) и т.д. с уже нужным t из useLocale()).

export function lossReasons(t: (key: string) => string) {
  return [
    { key: 'EXPENSIVE', label: t('dealConstants.lossExpensive') },
    { key: 'WENT_TO_COMPETITORS', label: t('dealConstants.lossCompetitors') },
    { key: 'OUT_OF_STOCK', label: t('dealConstants.lossOutOfStock') },
    { key: 'IGNORED', label: t('dealConstants.lossIgnored') },
    { key: 'NOT_TARGET_AUDIENCE', label: t('dealConstants.lossNotTarget') },
    { key: 'OTHER', label: t('dealConstants.lossOther') },
  ]
}

// legacy — старое значение «Удалённая оплата»: в выборе показываем, только если оно уже стоит в сделке.
export function paymentMethods(t: (key: string) => string) {
  return [
    { key: 'KASPI_TRANSFER', label: t('dealConstants.paymentKaspiTransfer') },
    { key: 'KASPI_QR', label: t('dealConstants.paymentKaspiQr') },
    { key: 'CASH', label: t('dealConstants.paymentCash') },
    { key: 'CARD', label: t('dealConstants.paymentCard') },
    { key: 'BANK_TRANSFER', label: t('dealConstants.paymentBank') },
    { key: 'REMOTE_PAYMENT', label: t('dealConstants.paymentRemote'), legacy: true },
  ]
}

export function deliveryMethods(t: (key: string) => string) {
  return [
    { key: 'OWN_DELIVERY', label: t('dealConstants.deliveryOwn') },
    { key: 'YANDEX', label: 'Яндекс' },
    { key: 'JET_LOGISTIC', label: 'JetLogistic' },
    { key: 'TRANSPORT_COMPANY', label: t('dealConstants.deliveryTransportCompany') },
  ]
}

export function money(n: number | null, locale: 'ru' | 'kk' | 'en' = 'ru') {
  if (n == null) return null
  return new Intl.NumberFormat({ ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }[locale]).format(n) + ' ₸'
}
