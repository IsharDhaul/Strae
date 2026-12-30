Pod::Spec.new do |s|
  s.name           = 'CleanVideo'
  s.version        = '1.0.0'
  s.summary        = 'Trims a video and takes out its location and other personal details'
  s.description    = s.summary
  s.author         = 'Strae'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.swift"
end
