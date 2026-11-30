import { barangays, municipalities, provinces, regions } from 'psgc'

const legacyRegionCodes = new Set([
  'NCR',
  'CAR',
  'Region I',
  'Region II',
  'Region III',
  'Region IV-A',
  'MIMAROPA',
  'Region V',
])

const regionPsgcCodes = {
  NCR: '13',
  CAR: '14',
  'Region I': '01',
  'Region II': '02',
  'Region III': '03',
  'Region IV-A': '04',
  MIMAROPA: '17',
  'Region V': '05',
  'Region VI': '06',
  'Region VII': '07',
  'Region VIII': '08',
  'Region IX': '09',
  'Region X': '10',
  'Region XI': '11',
  'Region XII': '12',
  'Region XIII': '16',
  BARMM: '15',
}

const municipalityAliases = {
  'Metro Manila|Manila': ['Tondo I Ii'],
  'Pangasinan|Pozzorubio': ['Pozorrubio'],
  'Cavite|General Mariano Alvarez': ['Gen Mariano Alvarez'],
  'Bohol|President Carlos P. Garcia': ['Pres Carlos P Garcia Pitogo'],
  'Zamboanga Del Norte|President Manuel A. Roxas': ['Pres Manuel A Roxas'],
  'Sultan Kudarat|Senator Ninoy Aquino': ['Sen Ninoy Aquino'],
  'Maguindanao del Norte|Kabuntalan': ['Kabuntalan Tumbao'],
  'Maguindanao del Sur|Datu Montawal': ['Pagagawan'],
  'Maguindanao del Sur|General Salipada K. Pendatun': ['Gen S K Pendatun'],
  'Maguindanao del Norte|Cotabato City': ['Cotabato City'],
}

const municipalityCodeOverrides = {
  'Metro Manila|Manila': '1339',
  'Maguindanao del Norte|Cotabato City': '129804',
  'Isabela City|Isabela City': '099701',
}

const normalizePlaceName = (name) =>
  String(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bcity\b|\bof\b|\bcapital\b/g, '')
    .replace(/[^a-z0-9]/g, '')

const allRegions = regions.all()
const allProvinces = provinces.all()
const allMunicipalities = municipalities.all()
const allBarangays = barangays.all()
const legacyRegions = allRegions.filter((region) => legacyRegionCodes.has(region.designation))
const legacyProvinces = allProvinces.filter((province) => legacyRegionCodes.has(province.region))
const legacyProvinceNames = new Set(legacyProvinces.map((province) => province.name))
const legacyMunicipalities = allMunicipalities.filter((municipality) =>
  legacyProvinceNames.has(municipality.province),
)
const isObsoleteMunicipality = (municipality) =>
  municipality.province === 'Maguindanao del Sur' && municipality.name === 'Pagagawan'

const regionRecords = [
  ...legacyRegions.map((region, index) => ({
    id: index + 1,
    code: region.designation,
    name: `${region.name} (${region.designation})`,
  })),
  ...allRegions
    .filter((region) => !legacyRegionCodes.has(region.designation))
    .map((region, index) => ({
      id: legacyRegions.length + index + 1,
      code: region.designation,
      name: `${region.name} (${region.designation})`,
    })),
]

const newerRegions = [
  { code: 'NIR', name: 'Negros Island Region (NIR)' },
]
newerRegions.forEach((region) => {
  if (!regionRecords.some((record) => record.code === region.code)) {
    regionRecords.push({ id: regionRecords.length + 1, ...region })
  }
})

const regionIds = new Map(regionRecords.map((region) => [region.code, region.id]))
const provinceRegionOverrides = new Map([
  ['Negros Occidental', 'NIR'],
  ['Negros Oriental', 'NIR'],
  ['Siquijor', 'NIR'],
])
const getProvinceRegionCode = (province) =>
  provinceRegionOverrides.get(province.name) || province.region

const provinceRecords = [
  ...legacyProvinces.map((province, index) => ({
    id: index + 1,
    region_id: regionIds.get(getProvinceRegionCode(province)),
    name: province.name,
  })),
  ...allProvinces
    .filter((province) => !legacyProvinceNames.has(province.name))
    .map((province, index) => ({
      id: legacyProvinces.length + index + 1,
      region_id: regionIds.get(getProvinceRegionCode(province)),
      name: province.name === 'Isabela City'
        ? 'Isabela City (Independent city)'
        : province.name,
    })),
]

const provinceIds = new Map(provinceRecords.map((province) => [province.name, province.id]))
const barangayGroups = new Map()
const barangayGroupsByName = new Map()

allBarangays.forEach((barangay) => {
  const code = String(barangay.code).padStart(9, '0')
  const municipalityCode = code.slice(0, 6)
  let group = barangayGroups.get(municipalityCode)

  if (!group) {
    group = {
      code: municipalityCode,
      provinceCode: code.slice(0, 4),
      regionCode: code.slice(0, 2),
      name: barangay.citymun,
      barangays: [],
    }
    barangayGroups.set(municipalityCode, group)
  }

  group.barangays.push(barangay)

  const normalizedName = normalizePlaceName(barangay.citymun)
  const namedGroups = barangayGroupsByName.get(normalizedName) || []
  if (!namedGroups.includes(group)) namedGroups.push(group)
  barangayGroupsByName.set(normalizedName, namedGroups)
})

const municipalitiesByProvince = new Map()
allMunicipalities.forEach((municipality) => {
  const provinceMunicipalities = municipalitiesByProvince.get(municipality.province) || []
  provinceMunicipalities.push(municipality)
  municipalitiesByProvince.set(municipality.province, provinceMunicipalities)
})

const provincePsgcCodes = new Map()
allProvinces.forEach((province) => {
  if (province.name === 'Metro Manila' || province.name === 'Isabela City') return

  const regionCode = regionPsgcCodes[province.region]
  const prefixCounts = new Map()
  ;(municipalitiesByProvince.get(province.name) || []).forEach((municipality) => {
    const normalizedName = normalizePlaceName(municipality.name)
    ;(barangayGroupsByName.get(normalizedName) || []).forEach((group) => {
      if (group.regionCode !== regionCode) return
      prefixCounts.set(group.provinceCode, (prefixCounts.get(group.provinceCode) || 0) + 1)
    })
  })

  const rankedPrefixes = [...prefixCounts].sort((left, right) => right[1] - left[1])
  if (rankedPrefixes.length && rankedPrefixes[0][1] !== rankedPrefixes[1]?.[1]) {
    provincePsgcCodes.set(province.name, rankedPrefixes[0][0])
  }
})

const createCityRecord = (municipality, id, provinceId, regionCode) => {
  const locationKey = `${municipality.province}|${municipality.name}`
  const codeOverride = municipalityCodeOverrides[locationKey]
  const provinceCode = provincePsgcCodes.get(municipality.province)
  const normalizedNames = [
    municipality.name,
    ...(municipalityAliases[locationKey] || []),
  ].map(normalizePlaceName)
  let matchingGroups

  if (codeOverride) {
    matchingGroups = [...barangayGroups.values()].filter((group) =>
      group.code.startsWith(codeOverride),
    )
  } else {
    matchingGroups = normalizedNames.flatMap(
      (name) => barangayGroupsByName.get(name) || [],
    )
    matchingGroups = matchingGroups.filter((group) =>
      group.regionCode === regionCode
      && (!provinceCode || group.provinceCode === provinceCode),
    )

    if (!matchingGroups.length) {
      matchingGroups = [...barangayGroups.values()].filter((group) =>
        group.regionCode === regionCode
        && (!provinceCode || group.provinceCode === provinceCode)
        && normalizedNames.some((name) =>
          normalizePlaceName(group.name).includes(name)
          || name.includes(normalizePlaceName(group.name)),
        ),
      )
    }
  }

  const selectedGroups = [...new Map(matchingGroups.map((group) => [group.code, group])).values()]
  return {
    id,
    province_id: provinceId,
    name: municipality.name === 'Quezon' ? 'Quezon City' : municipality.name,
    barangays: selectedGroups.flatMap((group) => group.barangays),
  }
}

const cityRecords = [
  ...legacyMunicipalities
    .map((municipality, index) => ({ municipality, id: index + 1 }))
    .filter(({ municipality }) => !isObsoleteMunicipality(municipality))
    .map(({ municipality, id }) =>
      createCityRecord(
        municipality,
        id,
        provinceIds.get(municipality.province),
        regionPsgcCodes[allProvinces.find((province) => province.name === municipality.province)?.region],
      ),
    ),
  ...allMunicipalities
    .filter((municipality) => !legacyProvinceNames.has(municipality.province))
    .map((municipality, index) => ({ municipality, id: legacyMunicipalities.length + index + 1 }))
    .filter(({ municipality }) => !isObsoleteMunicipality(municipality))
    .map(({ municipality, id }) =>
      createCityRecord(
        municipality,
        id,
        provinceIds.get(municipality.province),
        regionPsgcCodes[allProvinces.find((province) => province.name === municipality.province)?.region],
      ),
    ),
]

const isabelaCity = createCityRecord(
  { name: 'Isabela City', province: 'Isabela City' },
  allMunicipalities.length + 1,
  provinceRecords.find((province) =>
    province.name === 'Isabela City (Independent city)',
  )?.id,
  regionPsgcCodes['Region IX'],
)
cityRecords.push(isabelaCity)

const cityRecordsById = new Map(cityRecords.map((city) => [city.id, city]))

export const localGeography = {
  regions: () => regionRecords,
  provinces: (regionId) =>
    provinceRecords
      .filter((province) => province.region_id === Number(regionId))
      .map(({ id, name }) => ({ id, name })),
  cities: (provinceId) =>
    cityRecords
      .filter((city) => city.province_id === Number(provinceId))
      .map(({ id, province_id, name }) => ({ id, province_id, name })),
  barangays: (cityId) => {
    const city = cityRecordsById.get(Number(cityId))
    return (city?.barangays || []).map((barangay) => ({
      id: String(barangay.code),
      name: barangay.name,
    }))
  },
}
