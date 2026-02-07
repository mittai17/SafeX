
rule EICAR_Test_File {
    meta:
        description = "EICAR Test String"
        severity = "Critical"
    strings:
        $s1 = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
    condition:
        $s1
}

rule Webshell_Generic {
    meta:
        description = "Generic Webshell Keywords"
        severity = "High"
    strings:
        $php1 = "eval(base64_decode(" nocase
        $php2 = "shell_exec(" nocase
        $py1 = "os.system(" nocase
        $py2 = "subprocess.Popen(" nocase
    condition:
        any of them
}
