// Configuration constants and selectors for the SunBiz scraper

export const SELECTORS = {
  searchInput: "input[name='SearchTerm']",
  searchButton: "input[type='submit'][value='Search Now']",
  searchResultsTable: "#search-results tbody tr",
  resultTableCell: "td",
  resultDetailLink: "a",
  
  // Detail page selectors
  corporateName: ".corporationName p:nth-child(2)",
  documentId: "label[for='Detail_DocumentId'] + span",
  feiEinNumber: "label[for='Detail_FeiEinNumber'] + span",
  fileDate: "label[for='Detail_FileDate'] + span",
  entityStateCountry: "label[for='Detail_EntityStateCountry'] + span",
  status: "label[for='Detail_Status'] + span",
  
  // Sections (using nth-of-type selector)
  principalAddress: ".detailSection:nth-of-type(3) div",
  mailingAddress: ".detailSection:nth-of-type(4) div",
  registeredAgent: ".detailSection:nth-of-type(5) div",
  officerDirectorDetail: ".detailSection:nth-of-type(6) div",
  annualReports: ".detailSection:nth-of-type(7) table a",
  documentImages: ".detailSection:nth-of-type(8) table a",
};

export const URLs = {
  baseUrl: "https://search.sunbiz.org",
  searchPage: "https://search.sunbiz.org/Inquiry/CorporationSearch/ByName/",
};

export const BROWSER_OPTIONS = {
  headless: true,
  args: ["--no-sandbox"],
};

export const DEFAULT_TIMEOUT = 30000; // 30 seconds
export const DEFAULT_PORT = 8000;
