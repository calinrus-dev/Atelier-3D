use crate::license_protocol::Result;
use sha2::{Digest, Sha256};
use windows_sys::Win32::{
    Foundation::LocalFree,
    Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    },
    System::Registry::{RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RRF_SUBKEY_WOW6464KEY},
};
pub fn device_code() -> Result<String> {
    let key: Vec<u16> = "SOFTWARE\\Microsoft\\Cryptography\0"
        .encode_utf16()
        .collect();
    let name: Vec<u16> = "MachineGuid\0".encode_utf16().collect();
    let mut data = [0u16; 256];
    let mut len = (data.len() * 2) as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            key.as_ptr(),
            name.as_ptr(),
            RRF_RT_REG_SZ | RRF_SUBKEY_WOW6464KEY,
            std::ptr::null_mut(),
            data.as_mut_ptr().cast(),
            &mut len,
        )
    };
    if status != 0 {
        return Err("No se pudo leer el identificador de esta instalación de Windows".into());
    }
    let value =
        String::from_utf16_lossy(&data[..data.iter().position(|v| *v == 0).unwrap_or(data.len())]);
    if value.trim().is_empty() {
        return Err("Identificador de Windows vacío".into());
    }
    Ok(format!(
        "{:x}",
        Sha256::digest(format!(
            "Atelier3D/device/v1/{}",
            value.trim().to_lowercase()
        ))
    ))
}
/** Windows DPAPI: encrypted at rest for this Windows account, no embedded secret. */
pub fn protect(bytes: &[u8], encrypt: bool) -> Result<Vec<u8>> {
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len() as u32,
        pbData: bytes.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: std::ptr::null_mut(),
    };
    let ok = unsafe {
        if encrypt {
            CryptProtectData(
                &input,
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &input,
                std::ptr::null_mut(),
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        }
    };
    if ok == 0 {
        return Err("Windows no pudo proteger o leer los datos de licencia de esta cuenta".into());
    }
    let result =
        unsafe { std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec() };
    unsafe {
        LocalFree(output.pbData.cast());
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn windows_protection_and_stable_device() {
        let data = protect(b"clock-and-key-fixture", true).unwrap();
        assert_ne!(&data, b"clock-and-key-fixture");
        assert_eq!(protect(&data, false).unwrap(), b"clock-and-key-fixture");
        let mut damaged = data;
        damaged[20] ^= 1;
        assert!(protect(&damaged, false).is_err());
        let code = device_code().unwrap();
        assert!(crate::license_protocol::valid_device(&code));
        assert_eq!(code, device_code().unwrap());
    }
}
