use std::path::{Path, PathBuf};

// Checked as text because `Path` only parses drive prefixes and `\` on Windows.
fn has_normal_components(relative: &str) -> bool {
    relative
        .split('/')
        .all(|part| !matches!(part, "" | "." | "..") && !part.contains(['\\', ':', '%', '\0']))
}
/// Returns the canonical path of a file below `root`, following links only inside it.
pub fn resolve(root: &Path, relative: &str) -> Option<PathBuf> {
    if !has_normal_components(relative) {
        return None;
    }
    let path = root.join(relative).canonicalize().ok()?;
    (path.starts_with(root.canonicalize().ok()?) && path.is_file()).then_some(path)
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn serves_published_files() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("assets")).unwrap();
        for name in ["index.html", "assets/index-a1_B2.js", "assets/v1..2.css"] {
            fs::write(root.path().join(name), name).unwrap();
            let path = resolve(root.path(), name).unwrap();
            assert_eq!(fs::read_to_string(path).unwrap(), name);
        }
        assert_eq!(resolve(root.path(), "assets"), None);
        assert_eq!(resolve(root.path(), "missing.html"), None);
    }
    #[test]
    fn accepts_only_normal_components() {
        let mut names = vec![
            "",
            "/index.html",
            "//host/share/index.html",
            "C:index.html",
            "C:/index.html",
            "assets/C:/index.html",
            "index.html:stream",
            "\\index.html",
            "assets\\index.html",
            "..",
            "../index.html",
            "assets/../index.html",
            "./index.html",
            "assets//index.html",
            "assets/",
            "index.html\0.png",
            "assets%2findex.html",
            "%2e%2e/index.html",
        ];
        names.retain(|name| has_normal_components(name));
        assert!(names.is_empty(), "accepted {names:?}");
    }
    #[cfg(unix)]
    #[test]
    fn links_stay_inside_the_root() {
        use std::os::unix::fs::symlink;
        let root = tempfile::tempdir().unwrap();
        let other = tempfile::tempdir().unwrap();
        fs::write(root.path().join("index.html"), "page").unwrap();
        fs::write(other.path().join("note.txt"), "note").unwrap();
        symlink("index.html", root.path().join("home.html")).unwrap();
        symlink(other.path(), root.path().join("folder")).unwrap();
        symlink(other.path().join("note.txt"), root.path().join("note.txt")).unwrap();
        assert!(resolve(root.path(), "home.html").is_some());
        assert_eq!(resolve(root.path(), "folder/note.txt"), None);
        assert_eq!(resolve(root.path(), "note.txt"), None);
    }
}
