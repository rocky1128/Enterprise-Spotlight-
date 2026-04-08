[CmdletBinding()]
param(
  [Parameter(Mandatory = $false)]
  [string]$InputXlsx = "C:\Users\ishma\Downloads\Enterprise Spotlight - Entrepreneur Applications.xlsx",

  [Parameter(Mandatory = $false)]
  [string]$OutputDir = "",

  [Parameter(Mandatory = $false)]
  [string]$ConfigPath = "",

  [Parameter(Mandatory = $false)]
  [ValidateSet("heuristic", "model", "hybrid")]
  [string]$ScoringMode = "heuristic",

  [Parameter(Mandatory = $false)]
  [string]$OpenAIApiKey = "",

  [Parameter(Mandatory = $false)]
  [string]$OpenAIModel = "",

  [Parameter(Mandatory = $false)]
  [string]$OpenAIBaseUrl = "https://api.openai.com/v1",

  [Parameter(Mandatory = $false)]
  [int]$OpenAIMaxRetries = 3,

  [Parameter(Mandatory = $false)]
  [int]$OpenAITimeoutSec = 90,

  [Parameter(Mandatory = $false)]
  [double]$HybridModelWeight = 0.70
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($OutputDir)) {
  $OutputDir = Join-Path $PSScriptRoot "output"
}
if ([string]::IsNullOrWhiteSpace($ConfigPath)) {
  $ConfigPath = Join-Path $PSScriptRoot "screening-config.json"
}

$script:UseModelScoring = ($ScoringMode -eq "model" -or $ScoringMode -eq "hybrid")
$script:StagePrompts = @{}
$script:OpenAIModel = if (-not [string]::IsNullOrWhiteSpace($OpenAIModel)) { $OpenAIModel } elseif (-not [string]::IsNullOrWhiteSpace($env:OPENAI_MODEL)) { [string]$env:OPENAI_MODEL } else { "gpt-4o-mini" }
$script:OpenAIBaseUrl = ([string]$OpenAIBaseUrl).TrimEnd("/")
$script:OpenAIApiKey = if (-not [string]::IsNullOrWhiteSpace($OpenAIApiKey)) { $OpenAIApiKey } elseif (-not [string]::IsNullOrWhiteSpace($env:OPENAI_API_KEY)) { [string]$env:OPENAI_API_KEY } else { "" }
$script:OpenAIMaxRetries = [Math]::Max(1, [int]$OpenAIMaxRetries)
$script:OpenAITimeoutSec = [Math]::Max(15, [int]$OpenAITimeoutSec)
$script:HybridModelWeight = [Math]::Min(1.0, [Math]::Max(0.0, [double]$HybridModelWeight))

function Normalize-Whitespace {
  param([string]$Value)
  if ($null -eq $Value) { return "" }
  $t = $Value.Replace([char]0x00A0, " ")
  $t = $t -replace "[\r\n\t]", " "
  $t = $t -replace "\s+", " "
  return $t.Trim()
}

function Normalize-Key {
  param([string]$Value)
  $t = Normalize-Whitespace $Value
  $t = $t.ToLowerInvariant()
  $t = $t -replace "[^a-z0-9 ]", " "
  $t = $t -replace "\s+", " "
  return $t.Trim()
}

function Convert-CellRefToColumnIndex {
  param([string]$CellRef)
  if ([string]::IsNullOrWhiteSpace($CellRef)) { return 0 }
  $letters = ($CellRef -replace "\d", "").ToUpperInvariant()
  $index = 0
  foreach ($ch in $letters.ToCharArray()) {
    $index = ($index * 26) + ([int][char]$ch - [int][char]'A' + 1)
  }
  return $index
}

function Read-ZipEntryXml {
  param(
    [System.IO.Compression.ZipArchive]$Zip,
    [string]$EntryPath
  )
  $entry = $Zip.GetEntry($EntryPath)
  if (-not $entry) { return $null }
  $reader = [System.IO.StreamReader]::new($entry.Open())
  try {
    [xml]$reader.ReadToEnd()
  }
  finally {
    $reader.Close()
  }
}

function Get-CellValue {
  param(
    [System.Xml.XmlElement]$Cell,
    [System.Xml.XmlNamespaceManager]$Ns,
    [string[]]$SharedStrings
  )
  if (-not $Cell) { return "" }

  $cellType = [string]$Cell.GetAttribute("t")
  $valueNode = $Cell.SelectSingleNode("./x:v", $Ns)
  if ($cellType -eq "s") {
    if ($valueNode -and $valueNode.InnerText -match "^\d+$") {
      $idx = [int]$valueNode.InnerText
      if ($idx -ge 0 -and $idx -lt $SharedStrings.Count) {
        return Normalize-Whitespace $SharedStrings[$idx]
      }
    }
    return ""
  }

  if ($cellType -eq "inlineStr") {
    $inlineNodes = $Cell.SelectNodes("./x:is/x:t", $Ns)
    if ($inlineNodes -and $inlineNodes.Count -gt 0) {
      $parts = @()
      foreach ($n in $inlineNodes) {
        $parts += [string]$n.InnerText
      }
      return Normalize-Whitespace ($parts -join " ")
    }
    return ""
  }

  if ($valueNode) {
    return Normalize-Whitespace $valueNode.InnerText
  }

  return ""
}

function Read-XlsxRows {
  param([string]$Path)

  if (-not (Test-Path -LiteralPath $Path)) {
    throw "Input file not found: $Path"
  }

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [System.IO.Compression.ZipFile]::OpenRead($Path)
  try {
    $sheetXml = Read-ZipEntryXml -Zip $zip -EntryPath "xl/worksheets/sheet1.xml"
    if (-not $sheetXml) { throw "Could not find xl/worksheets/sheet1.xml in workbook." }

    $ns = [System.Xml.XmlNamespaceManager]::new($sheetXml.NameTable)
    $ns.AddNamespace("x", "http://schemas.openxmlformats.org/spreadsheetml/2006/main")

    $sharedStrings = @()
    $sharedXml = Read-ZipEntryXml -Zip $zip -EntryPath "xl/sharedStrings.xml"
    if ($sharedXml) {
      $nsShared = [System.Xml.XmlNamespaceManager]::new($sharedXml.NameTable)
      $nsShared.AddNamespace("x", "http://schemas.openxmlformats.org/spreadsheetml/2006/main")
      $siNodes = $sharedXml.SelectNodes("//x:si", $nsShared)
      foreach ($si in $siNodes) {
        $tNodes = $si.SelectNodes(".//x:t", $nsShared)
        $parts = @()
        foreach ($t in $tNodes) {
          $parts += [string]$t.InnerText
        }
        $sharedStrings += (Normalize-Whitespace ($parts -join " "))
      }
    }

    $rowNodes = $sheetXml.SelectNodes("//x:sheetData/x:row", $ns)
    if (-not $rowNodes -or $rowNodes.Count -lt 2) {
      throw "Workbook appears empty or has no data rows."
    }

    $headerRow = $rowNodes[0]
    $headerByCol = @{}
    $seen = @{}
    foreach ($cell in $headerRow.SelectNodes("./x:c", $ns)) {
      $col = Convert-CellRefToColumnIndex $cell.GetAttribute("r")
      if ($col -le 0) { continue }

      $rawHeader = Get-CellValue -Cell $cell -Ns $ns -SharedStrings $sharedStrings
      if ([string]::IsNullOrWhiteSpace($rawHeader)) {
        $rawHeader = "Column $col"
      }
      $baseKey = Normalize-Key $rawHeader
      if ([string]::IsNullOrWhiteSpace($baseKey)) {
        $baseKey = "column $col"
      }

      if ($seen.ContainsKey($baseKey)) {
        $seen[$baseKey] += 1
        $uniqueKey = "$baseKey __ $($seen[$baseKey])"
      }
      else {
        $seen[$baseKey] = 1
        $uniqueKey = $baseKey
      }

      $headerByCol[$col] = [PSCustomObject]@{
        RawHeader = $rawHeader
        Key       = $uniqueKey
      }
    }

    $dataRows = @()
    for ($i = 1; $i -lt $rowNodes.Count; $i++) {
      $rowNode = $rowNodes[$i]
      $rowValuesByCol = @{}
      foreach ($cell in $rowNode.SelectNodes("./x:c", $ns)) {
        $col = Convert-CellRefToColumnIndex $cell.GetAttribute("r")
        if ($col -le 0) { continue }
        $rowValuesByCol[$col] = Get-CellValue -Cell $cell -Ns $ns -SharedStrings $sharedStrings
      }

      $fields = [ordered]@{}
      foreach ($col in ($headerByCol.Keys | Sort-Object)) {
        $key = $headerByCol[$col].Key
        $v = ""
        if ($rowValuesByCol.ContainsKey($col)) { $v = [string]$rowValuesByCol[$col] }
        $fields[$key] = Normalize-Whitespace $v
      }

      $hasContent = $false
      foreach ($v in $fields.Values) {
        if (-not [string]::IsNullOrWhiteSpace($v)) { $hasContent = $true; break }
      }
      if (-not $hasContent) { continue }

      $dataRows += [PSCustomObject]@{
        RowNumber = [int]$rowNode.GetAttribute("r")
        Fields    = $fields
      }
    }

    return $dataRows
  }
  finally {
    $zip.Dispose()
  }
}

function Get-FirstFieldValue {
  param(
    [hashtable]$Fields,
    [string[]]$Patterns
  )
  foreach ($pattern in $Patterns) {
    $needle = Normalize-Key $pattern
    foreach ($k in $Fields.Keys) {
      if ($k -like "*$needle*") {
        $value = [string]$Fields[$k]
        if (-not [string]::IsNullOrWhiteSpace($value)) {
          return Normalize-Whitespace $value
        }
      }
    }
  }
  return ""
}

function Parse-FirstInt {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) { return $null }
  if ($Value -match "\d+") {
    return [int]$Matches[0]
  }
  return $null
}

function Parse-YesNo {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) { return $null }
  $t = Normalize-Key $Value
  if ($t -match "^yes\b") { return $true }
  if ($t -match "^no\b") { return $false }
  if ($t -like "* i consent *" -or $t -like "i consent*" -or $t -like "*i confirm*") { return $true }
  return $null
}

function Parse-YearsOperating {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) { return 0.0 }
  $t = Normalize-Key $Value
  if ($t -match "(\d+)\s*\+") {
    return [double]$Matches[1]
  }
  if ($t -match "(\d+)\s*(?:-|to)\s*(\d+)") {
    return [double](([int]$Matches[1] + [int]$Matches[2]) / 2.0)
  }
  if ($t -match "(\d+)") {
    return [double][int]$Matches[1]
  }
  return 0.0
}

function Parse-EmployeeCount {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) { return 0.0 }
  $t = Normalize-Key $Value
  if ($t -like "*solo*" -or $t -like "*no employees*") { return 1.0 }
  if ($t -match "(\d+)\s*(?:-|to)\s*(\d+)") {
    return [double](([int]$Matches[1] + [int]$Matches[2]) / 2.0)
  }
  if ($t -match "(\d+)") {
    return [double][int]$Matches[1]
  }
  return 0.0
}

function Normalize-Gender {
  param([string]$Value)
  $t = Normalize-Key $Value
  if ($t -like "*female*") { return "Female" }
  if ($t -like "*male*") { return "Male" }
  return "Unknown"
}

function Normalize-Region {
  param([string]$Value)
  $t = Normalize-Whitespace $Value
  if ([string]::IsNullOrWhiteSpace($t)) { return "Unknown" }
  return $t
}

function Clamp {
  param(
    [double]$Value,
    [double]$Min = 0.0,
    [double]$Max = 1.0
  )
  if ($Value -lt $Min) { return $Min }
  if ($Value -gt $Max) { return $Max }
  return $Value
}

function Get-KeywordHitCount {
  param(
    [string]$Text,
    [string[]]$Keywords
  )
  if ([string]::IsNullOrWhiteSpace($Text)) { return 0 }
  $normText = " " + (Normalize-Key $Text) + " "
  $hits = 0
  foreach ($k in $Keywords) {
    $needle = Normalize-Key $k
    if ($normText -like "*$needle*") { $hits += 1 }
  }
  return $hits
}

function Score-TextSignal {
  param(
    [string]$Text,
    [string[]]$Keywords,
    [double]$MaxScore,
    [int]$MinLength = 40,
    [int]$IdealLength = 260
  )
  if ([string]::IsNullOrWhiteSpace($Text)) { return 0.0 }
  $clean = Normalize-Whitespace $Text
  $length = $clean.Length

  $lenScore = 0.0
  if ($length -le $MinLength) {
    $lenScore = Clamp ($length / [double]$MinLength)
  }
  elseif ($length -ge $IdealLength) {
    $lenScore = 1.0
  }
  else {
    $lenScore = 0.5 + 0.5 * (($length - $MinLength) / [double]($IdealLength - $MinLength))
  }

  $kwTarget = [Math]::Max(3, [int][Math]::Ceiling($Keywords.Count * 0.30))
  $kwHits = Get-KeywordHitCount -Text $clean -Keywords $Keywords
  $kwScore = Clamp ($kwHits / [double]$kwTarget)

  $numericEvidence = 0.0
  if ($clean -match "\d") { $numericEvidence = 1.0 }

  $raw = (0.55 * $lenScore) + (0.35 * $kwScore) + (0.10 * $numericEvidence)
  return [Math]::Round((Clamp $raw) * $MaxScore, 2)
}

function Convert-ToDoubleSafe {
  param(
    $Value,
    [double]$DefaultValue = 0.0
  )
  if ($null -eq $Value) { return $DefaultValue }
  $text = [string]$Value
  if ([string]::IsNullOrWhiteSpace($text)) { return $DefaultValue }

  $parsed = 0.0
  if ([double]::TryParse($text, [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$parsed)) {
    return $parsed
  }
  if ([double]::TryParse($text, [ref]$parsed)) {
    return $parsed
  }
  return $DefaultValue
}

function Get-PropertyValueOrNull {
  param(
    $Object,
    [string]$PropertyName
  )
  if ($null -eq $Object) { return $null }
  $property = $Object.PSObject.Properties[$PropertyName]
  if ($null -eq $property) { return $null }
  return $property.Value
}

function Convert-OpenAIContentToText {
  param($Content)

  if ($null -eq $Content) { return "" }
  if ($Content -is [string]) { return [string]$Content }

  if ($Content -is [System.Collections.IEnumerable]) {
    $parts = @()
    foreach ($item in $Content) {
      if ($null -eq $item) { continue }
      if ($item -is [string]) {
        $parts += [string]$item
        continue
      }
      $textValue = Get-PropertyValueOrNull -Object $item -PropertyName "text"
      if (-not [string]::IsNullOrWhiteSpace([string]$textValue)) {
        $parts += [string]$textValue
        continue
      }
      $nested = Get-PropertyValueOrNull -Object $item -PropertyName "content"
      if (-not [string]::IsNullOrWhiteSpace([string]$nested)) {
        $parts += [string]$nested
        continue
      }
    }
    return ($parts -join "`n").Trim()
  }

  return [string]$Content
}

function Extract-JsonObjectFromText {
  param([string]$Text)
  if ([string]::IsNullOrWhiteSpace($Text)) {
    throw "Model response content is empty."
  }
  $candidate = $Text.Trim()
  if ($candidate -match '(?s)```(?:json)?\s*(\{.*\})\s*```') {
    $candidate = [string]$Matches[1]
  }
  elseif ($candidate -match '(?s)(\{.*\})') {
    $candidate = [string]$Matches[1]
  }
  return $candidate.Trim()
}

function Get-StageCriteriaSpec {
  param(
    [string]$StageName,
    [pscustomobject]$Config
  )
  switch ($StageName.ToLowerInvariant()) {
    "stage1" {
      return [ordered]@{
        problem_clarity    = [double]$Config.stageWeights.stage1.problem_clarity
        solution_strength  = [double]$Config.stageWeights.stage1.solution_strength
        market_monetization = [double]$Config.stageWeights.stage1.market_monetization
        scalability        = [double]$Config.stageWeights.stage1.scalability
        impact             = [double]$Config.stageWeights.stage1.impact
        founder_readiness  = [double]$Config.stageWeights.stage1.founder_readiness
        completeness       = [double]$Config.stageWeights.stage1.completeness
      }
    }
    "stage2" {
      return [ordered]@{
        investability      = [double]$Config.stageWeights.stage2.investability
        execution_readiness = [double]$Config.stageWeights.stage2.execution_readiness
        x_factor           = [double]$Config.stageWeights.stage2.x_factor
        you_factor         = [double]$Config.stageWeights.stage2.you_factor
      }
    }
    "stage3" {
      return [ordered]@{
        challenge_need     = [double]$Config.stageWeights.stage3.challenge_need
        problem_solving    = [double]$Config.stageWeights.stage3.problem_solving
        feasibility        = [double]$Config.stageWeights.stage3.feasibility
        innovation         = [double]$Config.stageWeights.stage3.innovation
      }
    }
    default {
      throw "Unknown stage name '$StageName'."
    }
  }
}

function Get-ApplicantStagePayload {
  param(
    [string]$StageName,
    [pscustomobject]$App
  )
  $payload = [ordered]@{
    stage = $StageName
    application = [ordered]@{
      application_id = $App.application_id
      row_number = $App.row_number
      full_name = $App.full_name
      age = $App.age
      gender = $App.gender
      is_pwd = $App.is_pwd
      region = $App.region
      business_name = $App.business_name
      business_sector = $App.business_sector
      years_operating = $App.years_operating
      employee_count = $App.employee_count
      is_registered = $App.is_registered
      completeness_percent = $App.completeness_percent
      business_description = $App.business_description
      problem_statement = $App.problem_statement
      solution_statement = $App.solution_statement
      target_market = $App.target_market
      revenue_model = $App.revenue_model
      scale_plan = $App.scale_plan
      motivation = $App.motivation
      impact_statement = $App.impact_statement
    }
  }

  if ($StageName -eq "stage2") {
    $payload["stage1_context"] = [ordered]@{
      stage1_score = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_score")
      stage1_problem_clarity = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_problem_clarity")
      stage1_solution_strength = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_solution_strength")
      stage1_market_monetization = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_market_monetization")
      stage1_scalability = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_scalability")
      stage1_impact = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_impact")
      stage1_founder_readiness = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_founder_readiness")
      stage1_completeness = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_completeness")
    }
  }

  if ($StageName -eq "stage3") {
    $payload["stage1_context"] = [ordered]@{
      stage1_score = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage1_score")
    }
    $payload["stage2_context"] = [ordered]@{
      stage2_score = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage2_score")
      stage2_investability = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage2_investability")
      stage2_execution_readiness = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage2_execution_readiness")
      stage2_x_factor = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage2_x_factor")
      stage2_you_factor = Convert-ToDoubleSafe (Get-PropertyValueOrNull -Object $App -PropertyName "stage2_you_factor")
    }
  }

  return $payload | ConvertTo-Json -Depth 8
}

function Load-StagePrompts {
  if (-not $script:UseModelScoring) { return }

  if ([string]::IsNullOrWhiteSpace($script:OpenAIApiKey)) {
    throw "Model scoring requested, but OPENAI_API_KEY (or -OpenAIApiKey) is missing."
  }

  $promptDir = Join-Path $PSScriptRoot "prompts"
  $paths = [ordered]@{
    stage1 = Join-Path $promptDir "stage1-evaluator.md"
    stage2 = Join-Path $promptDir "stage2-evaluator.md"
    stage3 = Join-Path $promptDir "stage3-evaluator.md"
  }

  foreach ($stage in $paths.Keys) {
    $promptPath = [string]$paths[$stage]
    if (-not (Test-Path -LiteralPath $promptPath)) {
      throw "Prompt file missing for ${stage}: $promptPath"
    }
    $script:StagePrompts[$stage] = Get-Content -LiteralPath $promptPath -Raw
  }
}

function Invoke-OpenAIStageScoreRaw {
  param(
    [string]$StageName,
    [pscustomobject]$App
  )
  $prompt = [string]$script:StagePrompts[$StageName]
  if ([string]::IsNullOrWhiteSpace($prompt)) {
    throw "Prompt text not loaded for $StageName."
  }

  $userPayload = Get-ApplicantStagePayload -StageName $StageName -App $App
  $userMessage = @"
Evaluate this application for $StageName.
Use the rubric from the system prompt exactly.
Return strict JSON only.

Application data (JSON):
$userPayload
"@

  $headers = @{
    Authorization = "Bearer $($script:OpenAIApiKey)"
    "Content-Type" = "application/json"
  }

  $uri = "$($script:OpenAIBaseUrl)/chat/completions"
  $response = $null
  $lastError = $null

  for ($attempt = 1; $attempt -le $script:OpenAIMaxRetries; $attempt++) {
    try {
      $requestBody = [ordered]@{
        model = $script:OpenAIModel
        temperature = 0
        response_format = @{
          type = "json_object"
        }
        messages = @(
          @{
            role = "system"
            content = $prompt
          },
          @{
            role = "user"
            content = $userMessage
          }
        )
      }

      $response = Invoke-RestMethod -Uri $uri -Method Post -Headers $headers -Body ($requestBody | ConvertTo-Json -Depth 10) -TimeoutSec $script:OpenAITimeoutSec
      break
    }
    catch {
      $lastError = $_
      if ($attempt -ge $script:OpenAIMaxRetries) { break }
      Start-Sleep -Seconds ([Math]::Min(20, 2 * $attempt))
    }
  }

  if ($null -eq $response) {
    throw "OpenAI call failed for $StageName after $($script:OpenAIMaxRetries) attempts. $($lastError.Exception.Message)"
  }

  $choice = $null
  if ($response.choices) {
    $choice = @($response.choices | Select-Object -First 1)[0]
  }
  $message = Get-PropertyValueOrNull -Object $choice -PropertyName "message"
  $content = Convert-OpenAIContentToText -Content (Get-PropertyValueOrNull -Object $message -PropertyName "content")
  if ([string]::IsNullOrWhiteSpace($content)) {
    throw "OpenAI returned empty content for $StageName."
  }

  $jsonText = Extract-JsonObjectFromText -Text $content
  $parsed = $jsonText | ConvertFrom-Json

  return [PSCustomObject]@{
    response_id = [string](Get-PropertyValueOrNull -Object $response -PropertyName "id")
    model = [string](Get-PropertyValueOrNull -Object $response -PropertyName "model")
    parsed = $parsed
    raw_json = $jsonText
  }
}

function Convert-ModelStageResult {
  param(
    [string]$StageName,
    $ParsedJson,
    [pscustomobject]$Config
  )
  $spec = Get-StageCriteriaSpec -StageName $StageName -Config $Config
  $criteria = @{}
  $normalizationNotes = @()

  foreach ($criterion in $spec.Keys) {
    $weight = [double]$spec[$criterion]
    $rawVal = Get-PropertyValueOrNull -Object $ParsedJson -PropertyName $criterion
    $score = Convert-ToDoubleSafe -Value $rawVal -DefaultValue 0.0

    if ($score -lt 0.0) {
      $score = 0.0
      $normalizationNotes += "$criterion:negative_clamped"
    }

    $weighted = $score
    if ($score -le 10.0 -and $weight -gt 10.0) {
      $weighted = ($score / 10.0) * $weight
      $normalizationNotes += "$criterion:scaled_from_10"
    }

    if ($weighted -gt $weight) {
      $weighted = $weight
      $normalizationNotes += "$criterion:clamped_to_weight"
    }

    $criteria[$criterion] = [Math]::Round($weighted, 2)
  }

  $total = [Math]::Round(($criteria.Values | Measure-Object -Sum).Sum, 2)
  $criteria["total"] = $total

  $reason = Normalize-Whitespace ([string](Get-PropertyValueOrNull -Object $ParsedJson -PropertyName "reason_summary"))
  if ([string]::IsNullOrWhiteSpace($reason)) {
    $reason = Get-TopCriteriaReason -Criteria $criteria
  }

  return [PSCustomObject]@{
    criteria = $criteria
    reason_summary = $reason
    normalization_notes = ($normalizationNotes -join "; ")
  }
}

function Score-StageWithModel {
  param(
    [string]$StageName,
    [pscustomobject]$App,
    [pscustomobject]$Config
  )
  $raw = Invoke-OpenAIStageScoreRaw -StageName $StageName -App $App
  $converted = Convert-ModelStageResult -StageName $StageName -ParsedJson $raw.parsed -Config $Config
  return [PSCustomObject]@{
    criteria = $converted.criteria
    reason_summary = $converted.reason_summary
    normalization_notes = $converted.normalization_notes
    response_id = $raw.response_id
    model = if (-not [string]::IsNullOrWhiteSpace($raw.model)) { $raw.model } else { $script:OpenAIModel }
    raw_json = $raw.raw_json
  }
}

function Blend-StageScores {
  param(
    [System.Collections.IDictionary]$HeuristicCriteria,
    [System.Collections.IDictionary]$ModelCriteria,
    [double]$ModelWeight = 0.70
  )
  $weight = Clamp $ModelWeight
  $blended = @{}

  foreach ($k in $HeuristicCriteria.Keys) {
    if ($k -eq "total") { continue }
    $h = Convert-ToDoubleSafe -Value $HeuristicCriteria[$k]
    $m = if ($ModelCriteria.ContainsKey($k)) { Convert-ToDoubleSafe -Value $ModelCriteria[$k] } else { $h }
    $blended[$k] = [Math]::Round(((1.0 - $weight) * $h) + ($weight * $m), 2)
  }

  $blended["total"] = [Math]::Round(($blended.Values | Measure-Object -Sum).Sum, 2)
  return $blended
}

function Get-CompletenessPercent {
  param([pscustomobject]$App)
  $required = @(
    $App.full_name,
    $App.age_raw,
    $App.gender_raw,
    $App.region_raw,
    $App.business_name,
    $App.business_sector,
    $App.business_description,
    $App.problem_statement,
    $App.solution_statement,
    $App.target_market,
    $App.revenue_model,
    $App.scale_plan,
    $App.motivation,
    $App.impact_statement
  )

  $present = 0
  foreach ($v in $required) {
    if (-not [string]::IsNullOrWhiteSpace((Normalize-Whitespace $v))) { $present += 1 }
  }
  return [Math]::Round(($present / [double]$required.Count) * 100.0, 2)
}

function Convert-ToApplication {
  param([pscustomobject]$Row)
  $f = [hashtable]$Row.Fields

  $app = [PSCustomObject]@{
    application_id        = [string](Get-FirstFieldValue -Fields $f -Patterns @("total"))
    row_number            = [int]$Row.RowNumber
    full_name             = [string](Get-FirstFieldValue -Fields $f -Patterns @("full name"))
    email                 = [string](Get-FirstFieldValue -Fields $f -Patterns @("email address"))
    phone                 = [string](Get-FirstFieldValue -Fields $f -Patterns @("phone number"))
    age_raw               = [string](Get-FirstFieldValue -Fields $f -Patterns @("age"))
    gender_raw            = [string](Get-FirstFieldValue -Fields $f -Patterns @("gender"))
    disability_raw        = [string](Get-FirstFieldValue -Fields $f -Patterns @("are you a person with disability"))
    region_raw            = [string](Get-FirstFieldValue -Fields $f -Patterns @("location region"))
    preferred_language    = [string](Get-FirstFieldValue -Fields $f -Patterns @("preferred language"))
    business_name         = [string](Get-FirstFieldValue -Fields $f -Patterns @("business name"))
    business_reg_number   = [string](Get-FirstFieldValue -Fields $f -Patterns @("business registration number"))
    business_registration = [string](Get-FirstFieldValue -Fields $f -Patterns @("business registration"))
    business_sector       = [string](Get-FirstFieldValue -Fields $f -Patterns @("business sector industry"))
    business_location     = [string](Get-FirstFieldValue -Fields $f -Patterns @("business location region district city town"))
    business_description  = [string](Get-FirstFieldValue -Fields $f -Patterns @("brief description of business"))
    employee_raw          = [string](Get-FirstFieldValue -Fields $f -Patterns @("no of employees"))
    operating_period_raw  = [string](Get-FirstFieldValue -Fields $f -Patterns @("how long have you been operating", "business longevity"))
    ownership_structure   = [string](Get-FirstFieldValue -Fields $f -Patterns @("ownership structure"))
    social_media          = [string](Get-FirstFieldValue -Fields $f -Patterns @("social media handles"))
    problem_statement     = [string](Get-FirstFieldValue -Fields $f -Patterns @("what is the problem your business aims to address"))
    solution_statement    = [string](Get-FirstFieldValue -Fields $f -Patterns @("describe your product service and its unique value proposition"))
    target_market         = [string](Get-FirstFieldValue -Fields $f -Patterns @("who is your target market customers"))
    revenue_model         = [string](Get-FirstFieldValue -Fields $f -Patterns @("what is your revenue model or monetization strategy"))
    scale_plan            = [string](Get-FirstFieldValue -Fields $f -Patterns @("how do you plan to scale your business in the next 2 5 years"))
    funding_history       = [string](Get-FirstFieldValue -Fields $f -Patterns @("have you received any funding or support for your business previously"))
    funding_source        = [string](Get-FirstFieldValue -Fields $f -Patterns @("which organization gave you the funding"))
    funding_amount        = [string](Get-FirstFieldValue -Fields $f -Patterns @("what was the funding amount"))
    funding_use           = [string](Get-FirstFieldValue -Fields $f -Patterns @("what did you use the funds for"))
    motivation            = [string](Get-FirstFieldValue -Fields $f -Patterns @("what motivated you to start your business"))
    impact_statement      = [string](Get-FirstFieldValue -Fields $f -Patterns @("how do you envision your business contributing to the development of ghana s economy and society"))
    consent_decl          = [string](Get-FirstFieldValue -Fields $f -Patterns @("consent declaration"))
    data_consent          = [string](Get-FirstFieldValue -Fields $f -Patterns @("data processing consent"))
  }

  if ([string]::IsNullOrWhiteSpace($app.application_id)) {
    $app.application_id = "ROW-$($app.row_number)"
  }

  $age = Parse-FirstInt $app.age_raw
  $app | Add-Member -NotePropertyName age -NotePropertyValue $age
  $app | Add-Member -NotePropertyName is_registered -NotePropertyValue (Parse-YesNo $app.business_registration)
  $app | Add-Member -NotePropertyName is_pwd -NotePropertyValue (Parse-YesNo $app.disability_raw)
  $app | Add-Member -NotePropertyName consent_ok -NotePropertyValue (Parse-YesNo $app.consent_decl)
  $app | Add-Member -NotePropertyName data_consent_ok -NotePropertyValue (Parse-YesNo $app.data_consent)
  $app | Add-Member -NotePropertyName years_operating -NotePropertyValue (Parse-YearsOperating $app.operating_period_raw)
  $app | Add-Member -NotePropertyName employee_count -NotePropertyValue (Parse-EmployeeCount $app.employee_raw)
  $app | Add-Member -NotePropertyName gender -NotePropertyValue (Normalize-Gender $app.gender_raw)
  $app | Add-Member -NotePropertyName region -NotePropertyValue (Normalize-Region $app.region_raw)
  $app | Add-Member -NotePropertyName completeness_percent -NotePropertyValue (Get-CompletenessPercent $app)

  return $app
}

function Evaluate-Eligibility {
  param([pscustomobject]$App)

  $issues = @()
  if ($null -eq $App.age) {
    $issues += "Missing age"
  }
  elseif ($App.age -lt 18 -or $App.age -gt 40) {
    $issues += "Age outside 18-40 range"
  }

  if ($App.is_registered -ne $true) {
    $issues += "Business not marked as registered"
  }
  if ($App.consent_ok -ne $true) {
    $issues += "Declaration consent missing"
  }
  if ($App.data_consent_ok -ne $true) {
    $issues += "Data processing consent missing"
  }
  if ([string]::IsNullOrWhiteSpace($App.problem_statement)) {
    $issues += "Missing problem statement"
  }
  if ([string]::IsNullOrWhiteSpace($App.solution_statement)) {
    $issues += "Missing solution statement"
  }
  if ([string]::IsNullOrWhiteSpace($App.revenue_model)) {
    $issues += "Missing revenue model"
  }

  return [PSCustomObject]@{
    pass  = ($issues.Count -eq 0)
    notes = if ($issues.Count -eq 0) { "Pass" } else { $issues -join "; " }
  }
}

function Get-TopCriteriaReason {
  param(
    [System.Collections.IDictionary]$Criteria,
    [string]$Exclude = ""
  )
  $rows = @()
  foreach ($k in $Criteria.Keys) {
    if ($k -eq "total" -or $k -eq $Exclude) { continue }
    $rows += [PSCustomObject]@{
      name  = $k
      score = [double]$Criteria[$k]
    }
  }
  $top = $rows | Sort-Object -Property score -Descending | Select-Object -First 3
  return ($top | ForEach-Object {
      $label = $_.name.Replace("_", " ")
      "${label}: $([Math]::Round($_.score, 1))"
    }) -join "; "
}

function Score-Stage1 {
  param(
    [pscustomobject]$App,
    [pscustomobject]$Config
  )
  $w = $Config.stageWeights.stage1
  $k = $Config.keywords

  $problem = Score-TextSignal -Text $App.problem_statement -Keywords @($k.problem) -MaxScore ([double]$w.problem_clarity)
  $solution = Score-TextSignal -Text $App.solution_statement -Keywords @($k.solution) -MaxScore ([double]$w.solution_strength)
  $market1 = Score-TextSignal -Text $App.target_market -Keywords @($k.market) -MaxScore 1.0
  $market2 = Score-TextSignal -Text $App.revenue_model -Keywords @($k.revenue) -MaxScore 1.0
  $market = [Math]::Round(((0.5 * $market1) + (0.5 * $market2)) * [double]$w.market_monetization, 2)
  $scale = Score-TextSignal -Text $App.scale_plan -Keywords @($k.scalability) -MaxScore ([double]$w.scalability)
  $impact1 = Score-TextSignal -Text $App.impact_statement -Keywords @($k.impact) -MaxScore 1.0
  $impact2 = Score-TextSignal -Text $App.motivation -Keywords @($k.resilience) -MaxScore 1.0
  $impact = [Math]::Round(((0.75 * $impact1) + (0.25 * $impact2)) * [double]$w.impact, 2)

  $longevityNorm = Clamp ($App.years_operating / 5.0)
  $teamNorm = Clamp ($App.employee_count / 10.0)
  $driveNorm = Clamp (Score-TextSignal -Text $App.motivation -Keywords @($k.resilience) -MaxScore 1.0)
  $founder = [Math]::Round(((0.45 * $driveNorm) + (0.30 * $longevityNorm) + (0.25 * $teamNorm)) * [double]$w.founder_readiness, 2)

  $completeness = [Math]::Round((Clamp ($App.completeness_percent / 100.0)) * [double]$w.completeness, 2)

  $criteria = @{
    problem_clarity    = $problem
    solution_strength  = $solution
    market_monetization = $market
    scalability        = $scale
    impact             = $impact
    founder_readiness  = $founder
    completeness       = $completeness
  }
  $criteria["total"] = [Math]::Round(($criteria.Values | Measure-Object -Sum).Sum, 2)
  return $criteria
}

function Score-Stage2 {
  param(
    [pscustomobject]$App,
    [pscustomobject]$Config
  )
  $w = $Config.stageWeights.stage2
  $k = $Config.keywords

  $revenueStrength = Score-TextSignal -Text $App.revenue_model -Keywords @($k.revenue) -MaxScore 1.0
  $scaleStrength = Score-TextSignal -Text $App.scale_plan -Keywords @($k.scalability) -MaxScore 1.0
  $opsStrength = (0.55 * (Clamp ($App.years_operating / 6.0))) + (0.45 * (Clamp ($App.employee_count / 12.0)))
  $regStrength = if ($App.is_registered -eq $true) { 1.0 } else { 0.0 }
  $investability = [Math]::Round(((0.35 * $revenueStrength) + (0.30 * $scaleStrength) + (0.20 * $opsStrength) + (0.15 * $regStrength)) * [double]$w.investability, 2)

  $executionText = Score-TextSignal -Text $App.business_description -Keywords @($k.solution) -MaxScore 1.0
  $execution = [Math]::Round(((0.45 * $executionText) + (0.35 * $opsStrength) + (0.20 * (Clamp ($App.completeness_percent / 100.0)))) * [double]$w.execution_readiness, 2)

  $innovationText = Score-TextSignal -Text ($App.solution_statement + " " + $App.scale_plan) -Keywords @($k.innovation) -MaxScore 1.0
  $impactText = Score-TextSignal -Text $App.impact_statement -Keywords @($k.impact) -MaxScore 1.0
  $xFactor = [Math]::Round(((0.65 * $innovationText) + (0.35 * $impactText)) * [double]$w.x_factor, 2)

  $youText = Score-TextSignal -Text $App.motivation -Keywords @($k.resilience) -MaxScore 1.0
  $youFactor = [Math]::Round(((0.70 * $youText) + (0.30 * (Clamp ($App.completeness_percent / 100.0)))) * [double]$w.you_factor, 2)

  $criteria = @{
    investability      = $investability
    execution_readiness = $execution
    x_factor           = $xFactor
    you_factor         = $youFactor
  }
  $criteria["total"] = [Math]::Round(($criteria.Values | Measure-Object -Sum).Sum, 2)
  return $criteria
}

function Score-Stage3 {
  param(
    [pscustomobject]$App,
    [hashtable]$Stage2Scores,
    [pscustomobject]$Config
  )
  $w = $Config.stageWeights.stage3
  $k = $Config.keywords

  $challengeNeed = Score-TextSignal -Text $App.problem_statement -Keywords @($k.problem) -MaxScore ([double]$w.challenge_need)

  $problemFit = Score-TextSignal -Text $App.problem_statement -Keywords @($k.problem) -MaxScore 1.0
  $solutionFit = Score-TextSignal -Text $App.solution_statement -Keywords @($k.solution) -MaxScore 1.0
  $marketFit = Score-TextSignal -Text $App.target_market -Keywords @($k.market) -MaxScore 1.0
  $problemSolving = [Math]::Round(((0.40 * $problemFit) + (0.40 * $solutionFit) + (0.20 * $marketFit)) * [double]$w.problem_solving, 2)

  $investabilityNorm = Clamp ($Stage2Scores.investability / [double]$Config.stageWeights.stage2.investability)
  $executionNorm = Clamp ($Stage2Scores.execution_readiness / [double]$Config.stageWeights.stage2.execution_readiness)
  $feasibility = [Math]::Round(((0.55 * $investabilityNorm) + (0.45 * $executionNorm)) * [double]$w.feasibility, 2)

  $innovationText = Score-TextSignal -Text ($App.solution_statement + " " + $App.scale_plan + " " + $App.impact_statement) -Keywords @($k.innovation) -MaxScore 1.0
  $innovation = [Math]::Round($innovationText * [double]$w.innovation, 2)

  $criteria = @{
    challenge_need = $challengeNeed
    problem_solving = $problemSolving
    feasibility = $feasibility
    innovation = $innovation
  }
  $criteria["total"] = [Math]::Round(($criteria.Values | Measure-Object -Sum).Sum, 2)
  return $criteria
}

function Select-WithFairness {
  param(
    [array]$RankedCandidates,
    [int]$TargetCount,
    [pscustomobject]$FairnessConfig,
    [string]$ScoreField,
    [string]$TieBreakerField
  )
  if ($RankedCandidates.Count -le $TargetCount) {
    return @($RankedCandidates)
  }

  $pool = @($RankedCandidates | Sort-Object -Property @{ Expression = $ScoreField; Descending = $true }, @{ Expression = $TieBreakerField; Descending = $true }, @{ Expression = "application_id"; Descending = $false })
  $femalePool = @($pool | Where-Object { $_.gender -eq "Female" }).Count
  $malePool = @($pool | Where-Object { $_.gender -eq "Male" }).Count
  $pwdPool = @($pool | Where-Object { $_.is_pwd -eq $true }).Count

  $minFemale = [Math]::Min($femalePool, [int][Math]::Ceiling($TargetCount * [double]$FairnessConfig.min_female_pct))
  $minMale = [Math]::Min($malePool, [int][Math]::Ceiling($TargetCount * [double]$FairnessConfig.min_male_pct))
  $minPwd = [Math]::Min($pwdPool, [int][Math]::Ceiling($TargetCount * [double]$FairnessConfig.min_pwd_pct))
  $minDistinctRegions = [Math]::Min(
    [int]$FairnessConfig.min_distinct_regions,
    @($pool | Where-Object { $_.region -ne "Unknown" } | Select-Object -ExpandProperty region -Unique).Count
  )

  $selected = @()
  $remaining = [System.Collections.Generic.List[object]]::new()
  foreach ($c in $pool) { $remaining.Add($c) }

  while ($selected.Count -lt $TargetCount -and $remaining.Count -gt 0) {
    $best = $null
    $bestAdjusted = [double]::NegativeInfinity
    $slotsLeft = $TargetCount - $selected.Count
    $afterSlots = $slotsLeft - 1

    $femaleNow = @($selected | Where-Object { $_.gender -eq "Female" }).Count
    $maleNow = @($selected | Where-Object { $_.gender -eq "Male" }).Count
    $pwdNow = @($selected | Where-Object { $_.is_pwd -eq $true }).Count
    $regionsNow = @($selected | Where-Object { $_.region -ne "Unknown" } | Select-Object -ExpandProperty region -Unique)

    foreach ($cand in $remaining.ToArray()) {
      $femaleNeed = [Math]::Max(0, $minFemale - $femaleNow)
      $maleNeed = [Math]::Max(0, $minMale - $maleNow)
      $pwdNeed = [Math]::Max(0, $minPwd - $pwdNow)
      $regionNeed = [Math]::Max(0, $minDistinctRegions - $regionsNow.Count)

      if ($cand.gender -ne "Female" -and $femaleNeed -gt $afterSlots) { continue }
      if ($cand.gender -ne "Male" -and $maleNeed -gt $afterSlots) { continue }
      if ($cand.is_pwd -ne $true -and $pwdNeed -gt $afterSlots) { continue }
      if (($cand.region -eq "Unknown" -or $regionsNow -contains $cand.region) -and $regionNeed -gt $afterSlots) { continue }

      $bonus = 0.0
      if ($femaleNeed -gt 0 -and $cand.gender -eq "Female") {
        $bonus += 8.0 * ($femaleNeed / [double]$slotsLeft)
      }
      if ($maleNeed -gt 0 -and $cand.gender -eq "Male") {
        $bonus += 8.0 * ($maleNeed / [double]$slotsLeft)
      }
      if ($pwdNeed -gt 0 -and $cand.is_pwd -eq $true) {
        $bonus += 10.0 * ($pwdNeed / [double]$slotsLeft)
      }
      if ($regionNeed -gt 0 -and $cand.region -ne "Unknown" -and $regionsNow -notcontains $cand.region) {
        $bonus += 6.0 * ($regionNeed / [double]$slotsLeft)
      }

      $adjusted = [double]$cand.$ScoreField + $bonus
      if ($adjusted -gt $bestAdjusted) {
        $bestAdjusted = $adjusted
        $best = $cand
      }
      elseif ($adjusted -eq $bestAdjusted -and $best) {
        if ([double]$cand.$ScoreField -gt [double]$best.$ScoreField) {
          $best = $cand
        }
        elseif ([double]$cand.$ScoreField -eq [double]$best.$ScoreField -and [double]$cand.$TieBreakerField -gt [double]$best.$TieBreakerField) {
          $best = $cand
        }
      }
    }

    if (-not $best) {
      $fallback = $remaining.ToArray() | Sort-Object -Property @{ Expression = $ScoreField; Descending = $true }, @{ Expression = $TieBreakerField; Descending = $true } | Select-Object -First 1
      if (-not $fallback) { break }
      $best = $fallback
    }

    $selected += $best
    [void]$remaining.Remove($best)
  }

  return @($selected | Sort-Object -Property @{ Expression = $ScoreField; Descending = $true }, @{ Expression = $TieBreakerField; Descending = $true }, @{ Expression = "application_id"; Descending = $false })
}

function Add-Ranks {
  param(
    [array]$Items,
    [string]$RankFieldName
  )
  for ($i = 0; $i -lt $Items.Count; $i++) {
    $Items[$i] | Add-Member -NotePropertyName $RankFieldName -NotePropertyValue ($i + 1) -Force
  }
}

function Get-DistributionSummary {
  param([array]$Items)
  return [PSCustomObject]@{
    total            = $Items.Count
    female           = @($Items | Where-Object { $_.gender -eq "Female" }).Count
    male             = @($Items | Where-Object { $_.gender -eq "Male" }).Count
    unknown_gender   = @($Items | Where-Object { $_.gender -eq "Unknown" }).Count
    pwd              = @($Items | Where-Object { $_.is_pwd -eq $true }).Count
    distinct_regions = @($Items | Where-Object { $_.region -ne "Unknown" } | Select-Object -ExpandProperty region -Unique).Count
  }
}

Write-Host "Loading config from $ConfigPath"
if (-not (Test-Path -LiteralPath $ConfigPath)) {
  throw "Config file not found: $ConfigPath"
}
$config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
Load-StagePrompts
Write-Host "Scoring mode: $ScoringMode"
if ($script:UseModelScoring) {
  Write-Host "OpenAI model: $($script:OpenAIModel)"
}

Write-Host "Reading applications from $InputXlsx"
$rows = Read-XlsxRows -Path $InputXlsx
$applications = @($rows | ForEach-Object { Convert-ToApplication $_ })

Write-Host "Scoring eligible applications for Stage 1"
$eligible = @()
foreach ($app in $applications) {
  $elig = Evaluate-Eligibility -App $app
  $app | Add-Member -NotePropertyName eligibility_pass -NotePropertyValue $elig.pass -Force
  $app | Add-Member -NotePropertyName eligibility_notes -NotePropertyValue $elig.notes -Force

  $s1Heuristic = Score-Stage1 -App $app -Config $config
  $s1Final = $s1Heuristic
  $stage1Reason = Get-TopCriteriaReason -Criteria $s1Heuristic
  $stage1Source = "heuristic"
  $stage1ModelResponseId = ""
  $stage1ModelName = ""
  $stage1ModelNotes = ""

  if ($script:UseModelScoring) {
    $s1Model = Score-StageWithModel -StageName "stage1" -App $app -Config $config
    $stage1ModelResponseId = [string]$s1Model.response_id
    $stage1ModelName = [string]$s1Model.model
    $stage1ModelNotes = [string]$s1Model.normalization_notes

    if ($ScoringMode -eq "model") {
      $s1Final = $s1Model.criteria
      $stage1Reason = [string]$s1Model.reason_summary
      $stage1Source = "model"
    }
    else {
      $s1Final = Blend-StageScores -HeuristicCriteria $s1Heuristic -ModelCriteria $s1Model.criteria -ModelWeight $script:HybridModelWeight
      $stage1Reason = "Hybrid blend (model weight $([Math]::Round($script:HybridModelWeight, 2))). Model: $([string]$s1Model.reason_summary)"
      $stage1Source = "hybrid"
    }
  }

  $app | Add-Member -NotePropertyName stage1_score -NotePropertyValue ([double]$s1Final.total) -Force
  $app | Add-Member -NotePropertyName stage1_problem_clarity -NotePropertyValue ([double]$s1Final.problem_clarity) -Force
  $app | Add-Member -NotePropertyName stage1_solution_strength -NotePropertyValue ([double]$s1Final.solution_strength) -Force
  $app | Add-Member -NotePropertyName stage1_market_monetization -NotePropertyValue ([double]$s1Final.market_monetization) -Force
  $app | Add-Member -NotePropertyName stage1_scalability -NotePropertyValue ([double]$s1Final.scalability) -Force
  $app | Add-Member -NotePropertyName stage1_impact -NotePropertyValue ([double]$s1Final.impact) -Force
  $app | Add-Member -NotePropertyName stage1_founder_readiness -NotePropertyValue ([double]$s1Final.founder_readiness) -Force
  $app | Add-Member -NotePropertyName stage1_completeness -NotePropertyValue ([double]$s1Final.completeness) -Force
  $app | Add-Member -NotePropertyName stage1_reason -NotePropertyValue $stage1Reason -Force
  $app | Add-Member -NotePropertyName stage1_scoring_source -NotePropertyValue $stage1Source -Force
  $app | Add-Member -NotePropertyName stage1_model_response_id -NotePropertyValue $stage1ModelResponseId -Force
  $app | Add-Member -NotePropertyName stage1_model_name -NotePropertyValue $stage1ModelName -Force
  $app | Add-Member -NotePropertyName stage1_model_notes -NotePropertyValue $stage1ModelNotes -Force

  if ($elig.pass) { $eligible += $app }
}

if ($eligible.Count -eq 0) {
  throw "No eligible applications found after applying baseline rules."
}

$stage1Target = [int]$config.targets.stage1
$stage2Target = [int]$config.targets.stage2
$stage3Target = [int]$config.targets.stage3

$stage1Selected = Select-WithFairness -RankedCandidates $eligible -TargetCount $stage1Target -FairnessConfig $config.fairness.stage1 -ScoreField "stage1_score" -TieBreakerField "stage1_founder_readiness"
Add-Ranks -Items $stage1Selected -RankFieldName "stage1_rank"

Write-Host "Scoring Stage 2 pool (Top $($stage1Selected.Count))"
foreach ($app in $stage1Selected) {
  $s2Heuristic = Score-Stage2 -App $app -Config $config
  $s2Final = $s2Heuristic
  $stage2Reason = Get-TopCriteriaReason -Criteria $s2Heuristic
  $stage2Source = "heuristic"
  $stage2ModelResponseId = ""
  $stage2ModelName = ""
  $stage2ModelNotes = ""

  if ($script:UseModelScoring) {
    $s2Model = Score-StageWithModel -StageName "stage2" -App $app -Config $config
    $stage2ModelResponseId = [string]$s2Model.response_id
    $stage2ModelName = [string]$s2Model.model
    $stage2ModelNotes = [string]$s2Model.normalization_notes

    if ($ScoringMode -eq "model") {
      $s2Final = $s2Model.criteria
      $stage2Reason = [string]$s2Model.reason_summary
      $stage2Source = "model"
    }
    else {
      $s2Final = Blend-StageScores -HeuristicCriteria $s2Heuristic -ModelCriteria $s2Model.criteria -ModelWeight $script:HybridModelWeight
      $stage2Reason = "Hybrid blend (model weight $([Math]::Round($script:HybridModelWeight, 2))). Model: $([string]$s2Model.reason_summary)"
      $stage2Source = "hybrid"
    }
  }

  $app | Add-Member -NotePropertyName stage2_score -NotePropertyValue ([double]$s2Final.total) -Force
  $app | Add-Member -NotePropertyName stage2_investability -NotePropertyValue ([double]$s2Final.investability) -Force
  $app | Add-Member -NotePropertyName stage2_execution_readiness -NotePropertyValue ([double]$s2Final.execution_readiness) -Force
  $app | Add-Member -NotePropertyName stage2_x_factor -NotePropertyValue ([double]$s2Final.x_factor) -Force
  $app | Add-Member -NotePropertyName stage2_you_factor -NotePropertyValue ([double]$s2Final.you_factor) -Force
  $app | Add-Member -NotePropertyName stage2_reason -NotePropertyValue $stage2Reason -Force
  $app | Add-Member -NotePropertyName stage2_scoring_source -NotePropertyValue $stage2Source -Force
  $app | Add-Member -NotePropertyName stage2_model_response_id -NotePropertyValue $stage2ModelResponseId -Force
  $app | Add-Member -NotePropertyName stage2_model_name -NotePropertyValue $stage2ModelName -Force
  $app | Add-Member -NotePropertyName stage2_model_notes -NotePropertyValue $stage2ModelNotes -Force
}

$stage2Selected = Select-WithFairness -RankedCandidates $stage1Selected -TargetCount $stage2Target -FairnessConfig $config.fairness.stage2 -ScoreField "stage2_score" -TieBreakerField "stage2_you_factor"
Add-Ranks -Items $stage2Selected -RankFieldName "stage2_rank"

Write-Host "Scoring Stage 3 pool (Top $($stage2Selected.Count))"
foreach ($app in $stage2Selected) {
  $s2ref = @{
    investability = [double]$app.stage2_investability
    execution_readiness = [double]$app.stage2_execution_readiness
  }
  $s3Heuristic = Score-Stage3 -App $app -Stage2Scores $s2ref -Config $config
  $s3Final = $s3Heuristic
  $stage3Reason = Get-TopCriteriaReason -Criteria $s3Heuristic
  $stage3Source = "heuristic"
  $stage3ModelResponseId = ""
  $stage3ModelName = ""
  $stage3ModelNotes = ""

  if ($script:UseModelScoring) {
    $s3Model = Score-StageWithModel -StageName "stage3" -App $app -Config $config
    $stage3ModelResponseId = [string]$s3Model.response_id
    $stage3ModelName = [string]$s3Model.model
    $stage3ModelNotes = [string]$s3Model.normalization_notes

    if ($ScoringMode -eq "model") {
      $s3Final = $s3Model.criteria
      $stage3Reason = [string]$s3Model.reason_summary
      $stage3Source = "model"
    }
    else {
      $s3Final = Blend-StageScores -HeuristicCriteria $s3Heuristic -ModelCriteria $s3Model.criteria -ModelWeight $script:HybridModelWeight
      $stage3Reason = "Hybrid blend (model weight $([Math]::Round($script:HybridModelWeight, 2))). Model: $([string]$s3Model.reason_summary)"
      $stage3Source = "hybrid"
    }
  }

  $app | Add-Member -NotePropertyName stage3_score -NotePropertyValue ([double]$s3Final.total) -Force
  $app | Add-Member -NotePropertyName stage3_challenge_need -NotePropertyValue ([double]$s3Final.challenge_need) -Force
  $app | Add-Member -NotePropertyName stage3_problem_solving -NotePropertyValue ([double]$s3Final.problem_solving) -Force
  $app | Add-Member -NotePropertyName stage3_feasibility -NotePropertyValue ([double]$s3Final.feasibility) -Force
  $app | Add-Member -NotePropertyName stage3_innovation -NotePropertyValue ([double]$s3Final.innovation) -Force
  $app | Add-Member -NotePropertyName stage3_reason -NotePropertyValue $stage3Reason -Force
  $app | Add-Member -NotePropertyName stage3_scoring_source -NotePropertyValue $stage3Source -Force
  $app | Add-Member -NotePropertyName stage3_model_response_id -NotePropertyValue $stage3ModelResponseId -Force
  $app | Add-Member -NotePropertyName stage3_model_name -NotePropertyValue $stage3ModelName -Force
  $app | Add-Member -NotePropertyName stage3_model_notes -NotePropertyValue $stage3ModelNotes -Force
}

$stage3Selected = Select-WithFairness -RankedCandidates $stage2Selected -TargetCount $stage3Target -FairnessConfig $config.fairness.stage3 -ScoreField "stage3_score" -TieBreakerField "stage3_innovation"
Add-Ranks -Items $stage3Selected -RankFieldName "stage3_rank"

foreach ($app in $applications) {
  $app | Add-Member -NotePropertyName in_top_100 -NotePropertyValue ($stage1Selected.application_id -contains $app.application_id) -Force
  $app | Add-Member -NotePropertyName in_top_50 -NotePropertyValue ($stage2Selected.application_id -contains $app.application_id) -Force
  $app | Add-Member -NotePropertyName in_top_24 -NotePropertyValue ($stage3Selected.application_id -contains $app.application_id) -Force
}

if (-not (Test-Path -LiteralPath $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$timestamp = (Get-Date).ToString("yyyyMMdd-HHmmss")
$allPath = Join-Path $OutputDir "all_applicants_scored_$timestamp.csv"
$s100Path = Join-Path $OutputDir "shortlist_top100_$timestamp.csv"
$s50Path = Join-Path $OutputDir "shortlist_top50_$timestamp.csv"
$s24Path = Join-Path $OutputDir "shortlist_top24_$timestamp.csv"
$summaryPath = Join-Path $OutputDir "summary_$timestamp.md"
$auditPath = Join-Path $OutputDir "audit_$timestamp.json"

$exportColumns = @(
  "application_id",
  "row_number",
  "full_name",
  "email",
  "phone",
  "age",
  "gender",
  "is_pwd",
  "region",
  "business_name",
  "business_sector",
  "is_registered",
  "eligibility_pass",
  "eligibility_notes",
  "completeness_percent",
  "stage1_score",
  "stage1_problem_clarity",
  "stage1_solution_strength",
  "stage1_market_monetization",
  "stage1_scalability",
  "stage1_impact",
  "stage1_founder_readiness",
  "stage1_completeness",
  "stage1_reason",
  "stage1_scoring_source",
  "stage1_model_name",
  "stage1_model_response_id",
  "stage1_model_notes",
  "stage1_rank",
  "stage2_score",
  "stage2_investability",
  "stage2_execution_readiness",
  "stage2_x_factor",
  "stage2_you_factor",
  "stage2_reason",
  "stage2_scoring_source",
  "stage2_model_name",
  "stage2_model_response_id",
  "stage2_model_notes",
  "stage2_rank",
  "stage3_score",
  "stage3_challenge_need",
  "stage3_problem_solving",
  "stage3_feasibility",
  "stage3_innovation",
  "stage3_reason",
  "stage3_scoring_source",
  "stage3_model_name",
  "stage3_model_response_id",
  "stage3_model_notes",
  "stage3_rank",
  "in_top_100",
  "in_top_50",
  "in_top_24"
)

$applications | Select-Object -Property $exportColumns | Export-Csv -LiteralPath $allPath -NoTypeInformation -Encoding UTF8
$stage1Selected | Select-Object -Property $exportColumns | Export-Csv -LiteralPath $s100Path -NoTypeInformation -Encoding UTF8
$stage2Selected | Select-Object -Property $exportColumns | Export-Csv -LiteralPath $s50Path -NoTypeInformation -Encoding UTF8
$stage3Selected | Select-Object -Property $exportColumns | Export-Csv -LiteralPath $s24Path -NoTypeInformation -Encoding UTF8

$sumEligible = Get-DistributionSummary -Items $eligible
$sum100 = Get-DistributionSummary -Items $stage1Selected
$sum50 = Get-DistributionSummary -Items $stage2Selected
$sum24 = Get-DistributionSummary -Items $stage3Selected

$summaryMd = @(
  "# Enterprise Spotlight AI Screening Run",
  "",
  "Generated: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")",
  "- Scoring mode: $ScoringMode",
  "- OpenAI model: $(if ($script:UseModelScoring) { $script:OpenAIModel } else { "N/A" })",
  "- Hybrid model weight: $(if ($ScoringMode -eq "hybrid") { [Math]::Round($script:HybridModelWeight, 2) } else { "N/A" })",
  "",
  "## Pipeline Outcome",
  "- Total applications parsed: $($applications.Count)",
  "- Eligible after hard filters: $($eligible.Count)",
  "- Top 100 selected: $($stage1Selected.Count)",
  "- Top 50 selected: $($stage2Selected.Count)",
  "- Top 24 selected: $($stage3Selected.Count)",
  "",
  "## Diversity Snapshot",
  "| Pool | Total | Female | Male | Unknown Gender | PWD | Distinct Regions |",
  "|---|---:|---:|---:|---:|---:|---:|",
  "| Eligible | $($sumEligible.total) | $($sumEligible.female) | $($sumEligible.male) | $($sumEligible.unknown_gender) | $($sumEligible.pwd) | $($sumEligible.distinct_regions) |",
  "| Top 100 | $($sum100.total) | $($sum100.female) | $($sum100.male) | $($sum100.unknown_gender) | $($sum100.pwd) | $($sum100.distinct_regions) |",
  "| Top 50 | $($sum50.total) | $($sum50.female) | $($sum50.male) | $($sum50.unknown_gender) | $($sum50.pwd) | $($sum50.distinct_regions) |",
  "| Top 24 | $($sum24.total) | $($sum24.female) | $($sum24.male) | $($sum24.unknown_gender) | $($sum24.pwd) | $($sum24.distinct_regions) |",
  "",
  "## Files",
  "- All scored applicants: $allPath",
  "- Top 100 shortlist: $s100Path",
  "- Top 50 shortlist: $s50Path",
  "- Top 24 shortlist: $s24Path",
  "- Audit JSON: $auditPath"
)
$summaryMd -join [Environment]::NewLine | Set-Content -LiteralPath $summaryPath -Encoding UTF8

$audit = [PSCustomObject]@{
  generated_at = (Get-Date).ToString("o")
  input_file = $InputXlsx
  config_file = $ConfigPath
  scoring = [PSCustomObject]@{
    mode = $ScoringMode
    hybrid_model_weight = if ($ScoringMode -eq "hybrid") { [Math]::Round($script:HybridModelWeight, 4) } else { $null }
    openai_model = if ($script:UseModelScoring) { $script:OpenAIModel } else { $null }
    openai_base_url = if ($script:UseModelScoring) { $script:OpenAIBaseUrl } else { $null }
    prompt_files = if ($script:UseModelScoring) {
      [PSCustomObject]@{
        stage1 = (Join-Path $PSScriptRoot "prompts\stage1-evaluator.md")
        stage2 = (Join-Path $PSScriptRoot "prompts\stage2-evaluator.md")
        stage3 = (Join-Path $PSScriptRoot "prompts\stage3-evaluator.md")
      }
    }
    else {
      $null
    }
  }
  outputs = [PSCustomObject]@{
    all_scored = $allPath
    top100 = $s100Path
    top50 = $s50Path
    top24 = $s24Path
    summary = $summaryPath
  }
  counts = [PSCustomObject]@{
    parsed = $applications.Count
    eligible = $eligible.Count
    top100 = $stage1Selected.Count
    top50 = $stage2Selected.Count
    top24 = $stage3Selected.Count
  }
  diversity = [PSCustomObject]@{
    eligible = $sumEligible
    top100 = $sum100
    top50 = $sum50
    top24 = $sum24
  }
}
$audit | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $auditPath -Encoding UTF8

Write-Host ""
Write-Host "Done."
Write-Host "Top 100: $s100Path"
Write-Host "Top 50 : $s50Path"
Write-Host "Top 24 : $s24Path"
Write-Host "Summary: $summaryPath"
