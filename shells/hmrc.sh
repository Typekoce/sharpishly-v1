# Services catalog
curl -s "http://sharpishly2.test/php/hmrc/services" | jq

# VAT obligations & return submission
curl -s -X POST "http://sharpishly2.test/php/hmrc/vat" \
  -H "Content-Type: application/json" \
  -d '{"action":"GetObligations","params":{"vrn":"123456789"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/hmrc/vat" \
  -H "Content-Type: application/json" \
  -d '{"action":"SubmitReturn","params":{"vrn":"123456789","periodKey":"#001","vatDueSales":1400.00,"vatDueAcquisitions":0,"vatReclaimedCurrPeriod":350.00}}' | jq

# Self Assessment (MTD ITSA)
curl -s -X POST "http://sharpishly2.test/php/hmrc/self_assessment" \
  -H "Content-Type: application/json" \
  -d '{"action":"SubmitQuarterlyUpdate","params":{"nino":"QQ123456C","businessId":"XAIS12345678901","periodId":"Q1","turnover":12500.00,"allowableExpenses":2100.00}}' | jq

# PAYE RTI (FPS)
curl -s -X POST "http://sharpishly2.test/php/hmrc/paye" \
  -H "Content-Type: application/json" \
  -d '{"action":"SubmitFps","params":{"empRef":"123/AB456","taxMonth":9,"grossPay":4500.00,"incomeTax":720.00,"nationalInsurance":380.00,"nino":"QQ123456C"}}' | jq

# Corporation Tax (CT600)
curl -s -X POST "http://sharpishly2.test/php/hmrc/corporation_tax" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateReturn","params":{"crn":"12345678","periodEnd":"2026-03-31","taxableProfit":48000.00}}' | jq

# MTD sandbox test user & NI check
curl -s -X POST "http://sharpishly2.test/php/hmrc/mtd" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateTestUser","params":{"label":"chorlton-dev"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/hmrc/ni" \
  -H "Content-Type: application/json" \
  -d '{"action":"GetNationalInsuranceRecord","params":{"nino":"QQ123456C"}}' | jq
