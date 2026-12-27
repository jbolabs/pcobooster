# Keeps the app from freezing on iOS 27 while React Native measures text; see PcobTextStorage.m.
Pod::Spec.new do |s|
  s.name           = 'PcobTextStorage'
  s.version        = '1.0.0'
  s.summary        = 'Text measured off the main thread never waits for it'
  s.description    = 'Stops text storage edits off the main thread from posting notifications.'
  s.license        = 'UNLICENSED'
  s.author         = 'pcobooster.com'
  s.homepage       = 'https://pcobooster.com'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.frameworks = 'UIKit'
  s.source_files = '**/*.m'
end
