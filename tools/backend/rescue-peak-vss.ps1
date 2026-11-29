#requires -Version 5.1
# This operation is tied to one local PostgreSQL cluster. The default is read-only.
param([switch]$Capture)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$data = Join-Path $root '.local-ai\peak-acceptance\session-oJEG1f\data'
$expectedId = '7713422376505984048'
$control = 'C:\Program Files\PostgreSQL\18\bin\pg_controldata.exe'
$backupRoot = Join-Path $root '.local-ai\database-backups'
$rescue = Join-Path $backupRoot "peak-vss-$expectedId"

function Assert-PlainDirectory([string]$path) {
    $attributes = [IO.File]::GetAttributes($path)
    if (($attributes -band [IO.FileAttributes]::ReparsePoint) -or
        -not ($attributes -band [IO.FileAttributes]::Directory)) {
        throw 'Expected an ordinary directory. Snapshot operation stopped.'
    }
}

function Assert-ProjectPath([string]$volume, [string]$relative) {
    $path = $volume.TrimEnd('\')
    foreach ($part in $relative.Split('\')) {
        $path += '\' + $part
        Assert-PlainDirectory $path
    }
}

function Assert-Cluster([string]$path) {
    Assert-PlainDirectory "$path\global"
    foreach ($name in @('global\pg_control','PG_VERSION')) {
        if ([IO.File]::GetAttributes("$path\$name") -band [IO.FileAttributes]::ReparsePoint) {
            throw 'Redirected PostgreSQL control or version file.'
        }
    }
    $lines = & $control -D $path
    if ($LASTEXITCODE -ne 0 -or -not ($lines -match ":\s*$expectedId\s*$") -or
        [IO.File]::ReadAllText("$path\PG_VERSION").Trim() -ne '18') {
        throw 'PostgreSQL source identifier or version mismatch.'
    }
}

function Assert-Storage([string]$path) {
    Assert-PlainDirectory "$path\pg_wal"
    Assert-PlainDirectory "$path\pg_tblspc"
    if ([IO.Directory]::GetFileSystemEntries("$path\pg_tblspc").Length -ne 0) {
        throw 'Tablespace layout changed. A separate scope check is required.'
    }
}

function Get-FileDigest([string]$path) {
    $stream = [IO.File]::OpenRead($path)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
    finally { $sha.Dispose(); $stream.Dispose() }
}

# Inspect entries one directory at a time. Never recurse through a junction.
function Copy-VerifiedTree([string]$from, [string]$to, [string]$relative, $manifest) {
    Assert-PlainDirectory $from
    [void][IO.Directory]::CreateDirectory($to)
    foreach ($entry in [IO.DirectoryInfo]::new($from).EnumerateFileSystemInfos()) {
        if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'A reparse point was found in the snapshot. Copy stopped.'
        }
        $name = $relative + $entry.Name
        $dest = $to + '\' + $entry.Name
        if ($entry.Attributes -band [IO.FileAttributes]::Directory) {
            $manifest.Add([pscustomobject]@{directory=$name})
            Copy-VerifiedTree $entry.FullName $dest ($name + '\') $manifest
        } else {
            # Create the file under the restricted destination ACL, not the source ACL.
            $inputFile = [IO.File]::OpenRead($entry.FullName)
            try {
                $outputFile = [IO.File]::Open($dest, 'CreateNew', 'Write', 'None')
                try { $inputFile.CopyTo($outputFile) } finally { $outputFile.Dispose() }
            } finally { $inputFile.Dispose() }
            [IO.File]::SetLastWriteTimeUtc($dest, $entry.LastWriteTimeUtc)
            $digest = Get-FileDigest $entry.FullName
            if ([IO.FileInfo]::new($dest).Length -ne $entry.Length -or (Get-FileDigest $dest) -ne $digest) {
                throw 'File content mismatch. Backup is unverified.'
            }
            $manifest.Add([pscustomobject]@{file=$name; bytes=$entry.Length; sha256=$digest})
        }
    }
}

if ([IO.Path]::GetPathRoot($data) -ne 'C:\') { throw 'Only C: is authorized.' }
$relativeData = $data.Substring(3)
Assert-ProjectPath 'C:\' $relativeData
Assert-ProjectPath 'C:\' $backupRoot.Substring(3)
Assert-Storage $data
if ([IO.File]::GetAttributes("$data\postmaster.pid") -band [IO.FileAttributes]::ReparsePoint) {
    throw 'Redirected postmaster metadata.'
}
$pidLines = [IO.File]::ReadAllLines("$data\postmaster.pid")
if ([IO.Path]::GetFullPath($pidLines[1]) -ne $data -or $pidLines[3] -ne '58209' -or
    $pidLines[5] -ne '127.0.0.1' -or $pidLines[7].Trim() -ne 'ready') {
    throw 'The recorded live cluster does not match the authorized source.'
}
$listener = @(Get-NetTCPConnection -LocalPort 58209 -State Listen)
if ($listener.Length -ne 1 -or $listener[0].OwningProcess -ne [int]$pidLines[0] -or
    $listener[0].LocalAddress -ne '127.0.0.1' -or (Get-Process -Id $pidLines[0]).Name -ne 'postgres') {
    throw 'Cannot verify the PostgreSQL listener.'
}
Assert-Cluster $data
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
$authorizedToken = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) -or
                   $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::BackupOperator)
Write-Output "Verified PostgreSQL 18, system $expectedId, PID $($pidLines[0]), loopback 58209, internal WAL, no tablespaces. VSS-capable group enabled: $authorizedToken"
if (-not $Capture) { return }
if (-not $authorizedToken) { throw 'Windows backup privilege unavailable. No snapshot requested.' }
if ($PSVersionTable.PSEdition -ne 'Desktop') { throw 'Use Windows PowerShell 5.1 for the Windows ACL APIs.' }
if (Test-Path -LiteralPath $rescue) { throw 'Rescue directory already exists. Inspect its receipt; do not request another snapshot.' }

# Apply the DACL at directory creation, before any database files are copied.
$acl = [Security.AccessControl.DirectorySecurity]::new()
$acl.SetAccessRuleProtection($true, $false)
foreach ($sid in @($identity.User.Value, 'S-1-5-18', 'S-1-5-32-544') | Select-Object -Unique) {
    $account = [Security.Principal.SecurityIdentifier]::new($sid)
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
        $account, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'))
}
[void][IO.Directory]::CreateDirectory($rescue, $acl)
Assert-PlainDirectory $rescue
$actualAcl = [IO.Directory]::GetAccessControl($rescue)
if (-not $actualAcl.AreAccessRulesProtected -or
    @($actualAcl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]) | Where-Object {
        $_.IdentityReference.Value -notin @($identity.User.Value, 'S-1-5-18', 'S-1-5-32-544')
    }).Count -ne 0) { throw 'Destination ACL check failed.' }

$lock = [IO.File]::Open("$rescue\capture.requested", 'CreateNew', 'Write', 'None')
$lock.Dispose()
$result = Invoke-CimMethod -Namespace root/cimv2 -ClassName Win32_ShadowCopy -MethodName Create -Arguments @{
    Volume='C:\'; Context='ClientAccessible'
}
if ($result.ReturnValue -ne 0) { throw "VSS Create returned $($result.ReturnValue). No retry." }
$ownedId = ([guid]::Parse($result.ShadowID)).ToString('B')
$filter = "ID = '$ownedId'"
$verified = $false
try {
    [IO.File]::WriteAllText("$rescue\snapshot-id.txt", $ownedId)
    $snap = Get-CimInstance -ClassName Win32_ShadowCopy -Filter $filter
    $volume = Get-CimInstance -ClassName Win32_Volume -Filter "DriveLetter='C:'" -Property DeviceID
    if ($snap.ID -ne $ownedId -or $snap.VolumeName -ne $volume.DeviceID -or
        $snap.DeviceObject -notmatch '^\\\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy[0-9]+$') {
        throw 'Snapshot source mismatch.'
    }
    Assert-ProjectPath $snap.DeviceObject $relativeData
    $frozen = $snap.DeviceObject + '\' + $relativeData
    Assert-Storage $frozen
    $manifest = [Collections.Generic.List[object]]::new()
    Copy-VerifiedTree $frozen "$rescue\data" '' $manifest
    Assert-Cluster "$rescue\data"
    $record = [ordered]@{systemIdentifier=$expectedId; snapshotId=$ownedId; files=$manifest}
    [IO.File]::WriteAllText("$rescue\verified.json", (ConvertTo-Json -InputObject $record -Depth 4))
    $verified = $true
    Write-Output "Verified immutable-source copy, $($manifest.Count) entries. Archive directory: $rescue"
} finally {
    if ($verified) {
        $ownSnapshot = Get-CimInstance -ClassName Win32_ShadowCopy -Filter $filter
        if ($null -eq $ownSnapshot -or $ownSnapshot.ID -ne $ownedId) { throw "Cannot confirm own snapshot $ownedId for cleanup." }
        Remove-CimInstance -InputObject $ownSnapshot
        if (Get-CimInstance -ClassName Win32_ShadowCopy -Filter $filter) { throw "Snapshot $ownedId still exists." }
        Write-Output 'Confirmed removal of the snapshot created by this invocation.'
    } else {
        Write-Warning "Copy incomplete. Preserve the single snapshot $ownedId for recovery; do not request another."
    }
}
